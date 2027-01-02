"""Growth and fee on the fund list, against the seeded local database."""
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.main import app
from app.models.reference import Scheme, SchemeExpenseRatio
from app.models.timeseries import DataSource, FundPeriodReturn
from app.repositories.fund_repository import FEES_MAX_AGE, GROWTH_MAX_AGE

client = TestClient(app)

BLUECHIP = "Northbridge Bluechip Equity Fund"
FLEXICAP = "Northbridge Flexi Cap Fund"
MIDCAP = "Meridian Midcap Opportunities Fund"
DEBT = "Meridian Short Duration Debt Fund"

TODAY = date.today()
THREE_YEARS = timedelta(days=1096)


@pytest.fixture
def figures():
    """add(name, growth=, fee=, age=) stores figures dated `age` days ago."""
    db = SessionLocal()
    source = DataSource(name="TEST FUND LIST SOURCE", source_type="manual")
    db.add(source)
    db.flush()
    added = []

    def add(name: str, growth: float | None = None, fee: float | None = None, age: timedelta = timedelta(0), levies: float = 0):
        scheme = db.query(Scheme).filter(Scheme.name == name).one()
        day = TODAY - age
        if growth is not None:
            variant = next(v for v in scheme.variants if v.plan == "direct" and v.option == "growth")
            added.append(
                FundPeriodReturn(
                    scheme_variant_id=variant.id, period="3y", return_pct=growth,
                    as_of_date=day, anchor_date=day - THREE_YEARS, source_id=source.id,
                )
            )
        if fee is not None:
            added.append(
                SchemeExpenseRatio(
                    scheme_id=scheme.id, as_of_date=day, direct_base=fee - levies, direct_brokerage=0,
                    direct_transaction=0, direct_levies=levies, direct_total=fee,
                )
            )
        db.add_all(added)
        db.commit()

    yield add
    for row in added:
        db.delete(row)
    db.commit()
    db.delete(source)
    db.commit()
    db.close()


def _list(**params) -> list[dict]:
    response = client.get("/api/funds", params=params)
    assert response.status_code == 200, response.text
    return response.json()["items"]


def _names(**params) -> list[str]:
    return [item["scheme_name"] for item in _list(**params)]


def test_growth_is_shown_a_year_not_in_total(figures):
    figures(BLUECHIP, growth=33.1, fee=0.74)
    item = next(i for i in _list() if i["scheme_name"] == BLUECHIP)
    # 1.10 ** 3 = 1.331
    assert item["growth_3y_pct"] == pytest.approx(10.0, abs=0.01)
    assert item["fee_pct"] == 0.74


def test_missing_and_old_figures_are_null(figures):
    figures(FLEXICAP, growth=20, age=GROWTH_MAX_AGE + timedelta(days=1))
    figures(MIDCAP, fee=1.0, age=FEES_MAX_AGE + timedelta(days=1))
    for item in _list():
        assert item["growth_3y_pct"] is None
        assert item["fee_pct"] is None
        assert item["own_fee_pct"] is None


def test_fee_is_the_total_with_the_funds_own_part_beside_it(figures):
    figures(BLUECHIP, fee=15.0, levies=14.25)
    item = next(i for i in _list() if i["scheme_name"] == BLUECHIP)
    assert item["fee_pct"] == 15.0
    assert item["own_fee_pct"] == 0.75
    assert BLUECHIP not in _names(max_fee=1), "the filter must go by what is really paid"


def test_sort_by_growth_puts_highest_first_and_unknown_last(figures):
    figures(MIDCAP, growth=-5)
    figures(FLEXICAP, growth=60)
    figures(DEBT, growth=20)
    assert _names(sort="growth") == [FLEXICAP, DEBT, MIDCAP, BLUECHIP]


def test_sort_by_fee_puts_lowest_first_and_unknown_last(figures):
    figures(FLEXICAP, fee=1.2)
    figures(BLUECHIP, fee=0.4)
    assert _names(sort="fee") == [BLUECHIP, FLEXICAP, MIDCAP, DEBT]


def test_sort_pages_and_searches(figures):
    figures(FLEXICAP, growth=60)
    assert _names(sort="growth", limit=1, offset=0) == [FLEXICAP]
    assert _names(sort="growth", limit=1, offset=1) == [MIDCAP]
    assert _names(sort="growth", search="Northbridge") == [FLEXICAP, BLUECHIP]


def test_unknown_sort_is_rejected():
    assert client.get("/api/funds", params={"sort": "best"}).status_code == 422


def _count(**params) -> int:
    return client.get("/api/funds/count", params=params).json()["count"]


def test_growth_and_fee_filters_work_together(figures):
    figures(BLUECHIP, growth=33.1, fee=0.4)
    figures(FLEXICAP, growth=60, fee=1.2)
    figures(DEBT, growth=5, fee=0.3)
    assert _names(min_growth=10) == [BLUECHIP, FLEXICAP]
    assert _names(max_fee=0.5) == [DEBT, BLUECHIP]
    assert _names(min_growth=10, max_fee=0.5, sort="fee") == [BLUECHIP]
    assert _names(min_growth=10, group="Debt") == []
    assert _count(min_growth=10, max_fee=0.5) == 1


def test_filters_leave_out_missing_and_old_figures(figures):
    figures(FLEXICAP, growth=60, age=GROWTH_MAX_AGE + timedelta(days=1))
    figures(MIDCAP, fee=0.1, age=FEES_MAX_AGE + timedelta(days=1))
    assert _names(min_growth=0) == []
    assert _names(max_fee=5) == []


def test_filters_agree_with_the_rounded_figures_shown(figures):
    # 9.96% a year is shown as 10.0%, 9.94% as 9.9%.
    figures(BLUECHIP, growth=(1.0996**3 - 1) * 100)
    figures(FLEXICAP, growth=(1.0994**3 - 1) * 100)
    # Parts of a fee added up in floating point.
    figures(MIDCAP, fee=0.1 + 0.2)
    assert _names(min_growth=10) == [BLUECHIP]
    assert _names(max_fee=0.3) == [MIDCAP]
