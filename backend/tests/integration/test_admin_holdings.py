"""Integration tests for the private holdings upload (/api/admin/holdings),
against the real local Postgres database."""
import io

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.core.database import SessionLocal
from app.main import app
from app.models.reference import AMC, FundFamily, Scheme, SchemeVariant, Sector, Security
from app.models.timeseries import DataSource, PortfolioHolding, PortfolioSnapshot

client = TestClient(app)

PASSWORD = "a long pässword 100%"
HEADERS = {"X-Admin-Password": "a%20long%20p%C3%A4ssword%20100%25"}
AMC_NAME = "Upload Test Fund House"


@pytest.fixture(autouse=True)
def admin_password():
    app.dependency_overrides[get_settings] = lambda: Settings(admin_password=PASSWORD)
    yield
    app.dependency_overrides.pop(get_settings)


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.rollback()
    session.close()


@pytest.fixture
def amc(db):
    amc = AMC(name=AMC_NAME)
    db.add(amc)
    db.flush()
    family = FundFamily(amc_id=amc.id, name=AMC_NAME)
    db.add(family)
    db.flush()
    # The retired fund has no Direct Growth plan, so the site does not show it.
    for name, option in [("Upload Test Fund", "growth"), ("Upload Other Fund", "growth"), ("Upload Retired Fund", "idcw")]:
        scheme = Scheme(fund_family_id=family.id, name=name, category="Equity")
        db.add(scheme)
        db.flush()
        db.add(SchemeVariant(scheme_id=scheme.id, plan="direct", option=option, amfi_code=f"UPL{scheme.id}"))
    db.commit()
    amc_id = amc.id

    yield amc

    db.rollback()
    schemes = db.query(Scheme.id).filter(Scheme.fund_family_id == family.id)
    snapshots = db.query(PortfolioSnapshot.id).filter(PortfolioSnapshot.scheme_id.in_(schemes))
    db.query(PortfolioHolding).filter(PortfolioHolding.snapshot_id.in_(snapshots)).delete(synchronize_session=False)
    db.query(PortfolioSnapshot).filter(PortfolioSnapshot.scheme_id.in_(schemes)).delete(synchronize_session=False)
    db.query(SchemeVariant).filter(SchemeVariant.scheme_id.in_(schemes)).delete(synchronize_session=False)
    db.query(Scheme).filter(Scheme.fund_family_id == family.id).delete()
    db.query(FundFamily).filter(FundFamily.amc_id == amc_id).delete()
    db.query(AMC).filter(AMC.id == amc_id).delete()
    db.query(Security).filter(Security.isin.like("INEUPL%")).delete(synchronize_session=False)
    db.query(Sector).filter(Sector.name == "Upload Test Sector").delete()
    db.query(DataSource).filter(DataSource.name == f"{AMC_NAME} monthly portfolio").delete()
    db.commit()


def _file(fund: str, *weights: float, total: float = 100.0) -> tuple:
    book = openpyxl.Workbook()
    for row in [
        [fund],
        ["Monthly Portfolio Statement as on November 30, 2026"],
        ["Name of the Instrument", "ISIN", "Industry / Rating", "Quantity", "Market Value (Rs. in Lakhs)", "% to Net Assets"],
        ["Equity & Equity related"],
        *([f"Upload Company {i}", f"INEUPL{i:06d}", "Upload Test Sector", 10, w, w] for i, w in enumerate(weights)),
        ["Grand Total", None, None, None, total, 100.0],
    ]:
        book.active.append(row)
    buffer = io.BytesIO()
    book.save(buffer)
    return ("files", (f"{fund}.xlsx", buffer.getvalue()))


def _post(step: str, amc, files: list, headers: dict = HEADERS, **fields):
    data = {"amc_id": str(amc.id), "month": "2026-11", **fields}
    return client.post(f"/api/admin/holdings/{step}", data=data, files=files, headers=headers)


def _stored(db, fund: str) -> list[tuple[str, float]]:
    db.rollback()
    rows = (
        db.query(Security.isin, PortfolioHolding.weight_pct)
        .join(PortfolioHolding, PortfolioHolding.security_id == Security.id)
        .join(PortfolioSnapshot, PortfolioSnapshot.id == PortfolioHolding.snapshot_id)
        .join(Scheme, Scheme.id == PortfolioSnapshot.scheme_id)
        .filter(Scheme.name == fund)
        .order_by(Security.isin)
    )
    return [(isin, float(weight)) for isin, weight in rows]


@pytest.mark.parametrize("headers", [{}, {"X-Admin-Password": "wrong"}])
def test_every_endpoint_refuses_a_missing_or_wrong_password(amc, db, headers):
    assert client.get("/api/admin/holdings/fund-houses", headers=headers).status_code == 401
    for step in ("check", "save"):
        assert _post(step, amc, [_file("Upload Test Fund", 100)], headers=headers).status_code == 401
    assert _stored(db, "Upload Test Fund") == []


@pytest.mark.parametrize("password", [None, "", "too short"])
def test_switched_off_without_a_long_enough_password(password):
    app.dependency_overrides[get_settings] = lambda: Settings(admin_password=password)
    response = client.get("/api/admin/holdings/fund-houses", headers={"X-Admin-Password": password or ""})
    assert response.status_code == 503


def test_lists_fund_houses_with_only_the_funds_the_site_shows(amc):
    houses = client.get("/api/admin/holdings/fund-houses", headers=HEADERS).json()
    assert {"id": amc.id, "name": AMC_NAME, "fund_count": 2} in houses


def test_check_reports_everything_and_stores_nothing(amc, db):
    body = _post("check", amc, [
        _file("Upload Test Fund", 60, 40),
        _file("Upload Other Fund", 60, 30),
        _file("Upload Unknown Fund", 100),
        ("files", ("page.xlsx", b"<html>Access denied</html>")),
    ]).json()
    assert (body["fund_house"], body["as_of_date"]) == (AMC_NAME, "2026-11-30")
    [ready] = body["ready"]
    assert (ready["name"], ready["holdings_count"], ready["total_value_rupees"]) == ("Upload Test Fund", 2, 10_000_000)
    assert ready["replaces_saved"] is False
    assert [fund["name"] for fund in body["held_back"]] == ["Upload Other Fund", "Upload Unknown Fund"]
    assert body["missing"] == []
    assert body["unreadable_files"] == [{"file_name": "page.xlsx", "reason": "not an .xlsx, .xls or .zip file"}]
    assert _stored(db, "Upload Test Fund") == []


def test_save_stores_only_ready_funds_and_a_later_save_replaces_them(amc, db):
    files = [_file("Upload Test Fund", 60, 40), _file("Upload Other Fund", 60, 30)]
    fingerprint = _post("check", amc, files).json()["fingerprint"]
    response = _post("save", amc, files, fingerprint=fingerprint)
    assert response.json() == {
        "fund_house": AMC_NAME, "as_of_date": "2026-11-30", "funds_saved": 1, "holdings_saved": 2,
    }
    assert _stored(db, "Upload Test Fund") == [("INEUPL000000", 60.0), ("INEUPL000001", 40.0)]
    assert _stored(db, "Upload Other Fund") == []

    corrected = [_file("Upload Test Fund", 100)]
    check = _post("check", amc, corrected).json()
    assert check["ready"][0]["replaces_saved"] is True
    assert check["missing"] == ["Upload Other Fund"]
    assert _post("save", amc, corrected, fingerprint=check["fingerprint"]).status_code == 200
    assert _stored(db, "Upload Test Fund") == [("INEUPL000000", 100.0)]


def test_save_refuses_files_that_were_not_the_ones_checked(amc, db):
    fingerprint = _post("check", amc, [_file("Upload Test Fund", 60, 40)]).json()["fingerprint"]
    assert _post("save", amc, [_file("Upload Test Fund", 50, 50)], fingerprint=fingerprint).status_code == 409
    assert _post("save", amc, [_file("Upload Test Fund", 60, 40)]).status_code == 409
    assert _stored(db, "Upload Test Fund") == []


@pytest.mark.parametrize("fields", [{"month": "2026-13"}, {"month": "2099-01"}, {"amc_id": "x"}])
def test_unusable_choices_are_rejected(amc, fields):
    assert _post("check", amc, [_file("Upload Test Fund", 100)], **fields).status_code == 422


def test_too_large_an_upload_is_refused_before_it_is_read(amc, monkeypatch):
    monkeypatch.setattr("app.api.admin_holdings.MAX_UPLOAD_BYTES", 100)
    assert _post("check", amc, [_file("Upload Test Fund", 100)]).status_code == 413
