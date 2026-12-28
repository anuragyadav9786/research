"""Integration tests for holdings kept as repository files, against the
real local Postgres database."""
from datetime import date

import pytest

from app.core.database import SessionLocal
from app.models.reference import AMC, FundFamily, Scheme, SchemeVariant, Security
from app.models.timeseries import DataSource, PortfolioHolding, PortfolioSnapshot
from data_pipeline.normalization.disclosure_types import DisclosureHolding, DisclosureScheme
from data_pipeline.orchestration.holdings_files import (
    HoldingsFileError,
    funds_lost_since_last_month,
    save_holdings_file,
    write_holdings_file,
)

AMC_NAME = "Holdings File Test Fund House"
AS_OF = date(2026, 11, 30)


@pytest.fixture
def db():
    session = SessionLocal()
    amc = AMC(name=AMC_NAME)
    session.add(amc)
    session.flush()
    family = FundFamily(amc_id=amc.id, name=AMC_NAME)
    session.add(family)
    session.flush()
    for i, name in enumerate(["File Test Fund", "File Twin Fund", "File Twin Fund"]):
        scheme = Scheme(fund_family_id=family.id, name=name, category="Equity")
        session.add(scheme)
        session.flush()
        session.add(SchemeVariant(scheme_id=scheme.id, plan="direct", option="growth", amfi_code=f"HFT{i}"))
    session.commit()
    amc_id, family_id = amc.id, family.id

    yield session

    session.rollback()
    schemes = session.query(Scheme.id).filter(Scheme.fund_family_id == family_id)
    snapshots = session.query(PortfolioSnapshot.id).filter(PortfolioSnapshot.scheme_id.in_(schemes))
    session.query(PortfolioHolding).filter(PortfolioHolding.snapshot_id.in_(snapshots)).delete(synchronize_session=False)
    session.query(PortfolioSnapshot).filter(PortfolioSnapshot.scheme_id.in_(schemes)).delete(synchronize_session=False)
    session.query(SchemeVariant).filter(SchemeVariant.scheme_id.in_(schemes)).delete(synchronize_session=False)
    session.query(Scheme).filter(Scheme.fund_family_id == family_id).delete()
    session.query(FundFamily).filter(FundFamily.id == family_id).delete()
    session.query(AMC).filter(AMC.id == amc_id).delete()
    session.query(Security).filter(Security.isin.like("INEHFT%")).delete(synchronize_session=False)
    session.query(DataSource).filter(DataSource.name == f"{AMC_NAME} monthly portfolio").delete()
    session.commit()
    session.close()


def _fund(*weights: float) -> DisclosureScheme:
    return DisclosureScheme("sheet", "Name in the source file", AS_OF, [
        DisclosureHolding(f"Company {i}", f"INEHFT{i:06d}", None, "CRISIL AAA", 10.0, weight * 1000, weight, 7.1, None, "debt")
        for i, weight in enumerate(weights)
    ])


def _stored(db) -> list[tuple]:
    rows = (
        db.query(PortfolioSnapshot.as_of_date, Scheme.name, Security.isin, PortfolioHolding.weight_pct,
                 PortfolioHolding.credit_rating, PortfolioHolding.ytm_pct)
        .join(PortfolioHolding, PortfolioHolding.snapshot_id == PortfolioSnapshot.id)
        .join(Scheme, Scheme.id == PortfolioSnapshot.scheme_id)
        .join(Security, Security.id == PortfolioHolding.security_id)
        .filter(Security.isin.like("INEHFT%"))
        .order_by(Security.isin)
    )
    return [(day, name, isin, float(weight), rating, float(ytm)) for day, name, isin, weight, rating, ytm in rows]


def test_a_written_file_is_saved_and_saving_again_replaces_it(db, tmp_path):
    path = tmp_path / "house.json.gz"
    write_holdings_file(path, AMC_NAME, AS_OF, {"File Test Fund": _fund(60, 40)})
    expected = [
        (AS_OF, "File Test Fund", "INEHFT000000", 60.0, "CRISIL AAA", 7.1),
        (AS_OF, "File Test Fund", "INEHFT000001", 40.0, "CRISIL AAA", 7.1),
    ]
    for _ in range(2):
        result = save_holdings_file(db, path)
        assert (result.schemes_written, result.holdings_written) == (1, 2)
        assert _stored(db) == expected


@pytest.mark.parametrize("name", ["File Unknown Fund", "File Twin Fund"])
def test_nothing_is_saved_when_any_fund_is_not_exactly_one_on_the_site(db, tmp_path, name):
    path = tmp_path / "house.json.gz"
    write_holdings_file(path, AMC_NAME, AS_OF, {"File Test Fund": _fund(100), name: _fund(100)})
    with pytest.raises(HoldingsFileError, match=name):
        save_holdings_file(db, path)
    assert _stored(db) == []


def test_an_unknown_fund_house_is_refused(db, tmp_path):
    path = tmp_path / "house.json.gz"
    write_holdings_file(path, "Nobody Mutual Fund", AS_OF, {"File Test Fund": _fund(100)})
    with pytest.raises(HoldingsFileError, match="Nobody Mutual Fund"):
        save_holdings_file(db, path)


def test_funds_missing_since_the_previous_file_are_listed(tmp_path):
    names = {"File Test Fund": _fund(100), "File Twin Fund": _fund(100)}
    write_holdings_file(tmp_path / "2026-10" / "house.json.gz", AMC_NAME, date(2026, 10, 31), {**names, "Older Fund": _fund(100)})
    write_holdings_file(tmp_path / "2026-11" / "house.json.gz", AMC_NAME, AS_OF, names)
    this_month = tmp_path / "2026-12" / "house.json.gz"
    assert funds_lost_since_last_month(this_month, {"File Test Fund"}) == ["File Twin Fund"]
    assert funds_lost_since_last_month(tmp_path / "2026-10" / "house.json.gz", set()) == []
