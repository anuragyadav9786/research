"""API tests for what the "Build a portfolio" page loads, against the seed data."""
import pytest
from fastapi.testclient import TestClient

import app.api.market as market_module
from app.core.database import SessionLocal
from app.main import app
from app.models.reference import Scheme

client = TestClient(app)


@pytest.fixture(scope="module")
def fund_id() -> int:
    db = SessionLocal()
    try:
        return db.query(Scheme).filter(Scheme.name == "Northbridge Bluechip Equity Fund").one().id
    finally:
        db.close()


def test_gives_monthly_prices_and_holdings(fund_id):
    body = client.get(f"/api/funds/{fund_id}/mix-data").json()
    daily = client.get(f"/api/funds/{fund_id}/nav-history").json()["fund_points"]
    assert body["name"] == "Northbridge Bluechip Equity Fund"
    assert body["history_pending"] is True
    assert 0 < len(body["prices"]) < len(daily)
    assert body["prices"][-1] in {round(p["value"], 4) for p in daily}
    ends = body["month_ends"]
    assert ends["first_month"] == body["first_month"]
    assert set(ends["prices"]) <= {round(p["value"], 4) for p in daily}
    assert body["holdings"] and all(h["weight_pct"] > 0 for h in body["holdings"])
    assert body["holds_funds"] is False


def test_unknown_fund():
    assert client.get("/api/funds/999999/mix-data").status_code == 404


def test_index_starts_at_100(monkeypatch):
    asked = []
    monkeypatch.setattr(market_module, "ensure_benchmark_history", lambda *args: asked.append(args[2]))
    body = client.get("/api/market/index-months").json()
    if body["prices"]:
        assert body["prices"][0] == 100
        assert body["month_ends"]["prices"]
        assert str(asked[0]) == "2013-01-01"
    else:
        assert body["first_month"] is None
        assert body["month_ends"] == {"first_month": None, "prices": []}
