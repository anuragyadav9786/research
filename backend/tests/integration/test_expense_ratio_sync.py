"""Yearly fees from AMFI's file to the fund API, against the seeded database.
The download itself is replaced; the file layout is the real one."""
import io
from datetime import date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from openpyxl import Workbook

import data_pipeline.orchestration.expense_ratio_sync as sync_module
from app.core.database import SessionLocal
from app.main import app
from app.models.reference import Scheme, SchemeExpenseRatio
from data_pipeline.orchestration.expense_ratio_sync import run_expense_ratio_sync
from data_pipeline.sources.amfi.expense_ratios import ExpenseRatioFetchError, parse_latest_fees

FUND = "Northbridge Bluechip Equity Fund"
TODAY = date.today()
PART_LABELS = [
    "Base Expense Ratio (BER) (%)",
    "Brokerage cost (%)",
    "Transaction Cost incurred for the purpose of execution of trade (%)",
    "Statutory Levies (including GST) (%)",
    "Total TER (%)",
]
HEADER = ["NSDL Scheme Code", "Scheme Name", "Scheme Type", "Scheme Category", "TER Date"] + [
    f"{plan} Plan - {label}" for plan in ("Regular", "Direct") for label in PART_LABELS
]
REGULAR = [1.0, 0.1, 0.0, 0.23, 1.33]
DIRECT = [0.5, 0.1, 0.0, 0.14, 0.74]
NONE = [0, 0, 0, 0, 0]


def _row(name=FUND, day=TODAY, regular=REGULAR, direct=DIRECT, code="X/1"):
    return [code, name, "Open Ended", "Equity", datetime(day.year, day.month, day.day), *regular, *direct]


def _file(*rows, header=HEADER) -> bytes:
    book = Workbook()
    for row in (header, *rows, ["For April of a financial year, the reference period is ..."]):
        book.active.append(row)
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.rollback()
    session.query(SchemeExpenseRatio).delete()
    session.commit()
    session.close()


def _sync(db, monkeypatch, *rows):
    monkeypatch.setattr(sync_module, "fetch_latest_fees", lambda month: parse_latest_fees(_file(*rows)))
    return run_expense_ratio_sync(db)


def _shown(db):
    scheme = db.query(Scheme).filter(Scheme.name == FUND).one()
    return TestClient(app).get(f"/api/funds/{scheme.id}").json()["fees"]


def test_newest_row_reaches_the_fund_page(db, monkeypatch):
    old = _row(day=TODAY - timedelta(days=1), direct=[9, 0, 0, 0, 9])
    result = _sync(db, monkeypatch, _row(name=FUND.upper()), old[:1] + [FUND.upper()] + old[2:], _row(name="Unknown Fund"))

    assert (result.saved, result.unmatched) == (1, ["Unknown Fund"])
    shown = _shown(db)
    assert shown["as_of_date"] == TODAY.isoformat()
    assert shown["direct"] == {"base": 0.5, "brokerage": 0.1, "transaction": 0.0, "levies": 0.14, "total": 0.74}
    assert "regular" not in shown
    assert db.query(SchemeExpenseRatio).one().regular_total == 1.33


def test_zero_means_not_reported_and_removes_the_old_fee(db, monkeypatch):
    _sync(db, monkeypatch, _row(regular=NONE))
    assert db.query(SchemeExpenseRatio).one().regular_total is None
    _sync(db, monkeypatch, _row(direct=NONE))
    assert _shown(db) is None


def test_two_amfi_schemes_with_one_name_are_left_out(db, monkeypatch):
    result = _sync(db, monkeypatch, _row(code="X/1"), _row(code="X/2"))
    assert result.saved == 0
    assert _shown(db) is None


def test_the_schemes_own_name_wins_over_its_alias(db, monkeypatch):
    monkeypatch.setattr(sync_module, "AMFI_NAME_ALIASES", {FUND: "Other Name Fund"})
    other = _row(name="Other Name Fund", direct=[2, 0, 0, 0, 2])
    _sync(db, monkeypatch, _row(), other)
    assert _shown(db)["direct"]["total"] == 0.74
    _sync(db, monkeypatch, other)
    assert _shown(db)["direct"]["total"] == 2


def test_a_fee_that_is_no_longer_reported_is_hidden(db, monkeypatch):
    _sync(db, monkeypatch, _row(day=TODAY - timedelta(days=61)))
    assert _shown(db) is None


def test_last_months_file_is_used_while_this_months_is_empty(db, monkeypatch):
    asked = []

    def fetch(month):
        asked.append(month)
        return parse_latest_fees(_file(*([] if len(asked) == 1 else [_row()])))

    monkeypatch.setattr(sync_module, "fetch_latest_fees", fetch)
    assert run_expense_ratio_sync(db, today=date(2027, 1, 1)).saved == 1
    assert asked == [date(2027, 1, 1), date(2026, 12, 1)]


def test_a_failed_download_keeps_what_is_stored(db, monkeypatch):
    _sync(db, monkeypatch, _row())

    def fail(month):
        raise ExpenseRatioFetchError("down")

    monkeypatch.setattr(sync_module, "fetch_latest_fees", fail)
    assert len(run_expense_ratio_sync(db).fetch_errors) == 2
    assert _shown(db)["direct"]["total"] == 0.74


@pytest.mark.parametrize("content", [b"<html>Error</html>", _file(header=["Something", "else"])])
def test_an_unknown_file_is_refused(content):
    with pytest.raises(ExpenseRatioFetchError):
        parse_latest_fees(content)
