"""Market Pulse against a made-up Nifty 500 history stored for the test."""
from datetime import date

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.main import app
from app.models.reference import Benchmark, Scheme
from app.models.timeseries import BenchmarkHistory, DataSource
from app.services import market_pulse_service
from app.services.market_regime_service import compute_regime_behavior

client = TestClient(app)

# Turning points; the days between are filled in on a straight line.
POINTS = {"2019-01-01": 90, "2019-03-01": 100, "2021-06-01": 70, "2023-06-01": 140, "2024-06-03": 112, "2025-03-31": 150}


def _line(points: dict) -> pd.Series:
    series = pd.Series({pd.Timestamp(d): float(v) for d, v in points.items()})
    return series.resample("D").interpolate()


@pytest.fixture
def nifty_500():
    db = SessionLocal()
    source = db.query(DataSource).first()
    made = []
    # An old index that stopped being updated must not be shown.
    for name, points in (
        ("Nifty 500 TRI", POINTS),
        ("Nifty Midcap 150 TRI", {"2022-01-03": 100, "2025-03-28": 200}),
        ("Nifty 50 TRI", {"2019-01-01": 100, "2024-01-01": 200}),
    ):
        assert db.query(Benchmark).filter(Benchmark.name == name).first() is None
        benchmark = Benchmark(name=name)
        db.add(benchmark)
        db.flush()
        made.append(benchmark)
        db.bulk_save_objects(
            BenchmarkHistory(benchmark_id=benchmark.id, date=d.date(), value=v, source_id=source.id)
            for d, v in _line(points).items()
        )
    db.commit()
    yield
    for benchmark in made:
        db.query(BenchmarkHistory).filter(BenchmarkHistory.benchmark_id == benchmark.id).delete()
        db.delete(benchmark)
    db.commit()
    db.close()


def test_pulse_shows_index_returns_and_periods(nifty_500):
    body = client.get("/api/market/pulse").json()

    assert [i["name"] for i in body["indices"]] == ["Nifty 500", "Nifty Midcap 150"]
    whole, midcap = body["indices"]
    line = _line(POINTS)
    assert whole["as_of_date"] == "2025-03-31"
    assert whole["return_1y_pct"] == pytest.approx((150 / line["2024-03-31"] - 1) * 100, abs=0.01)
    assert whole["return_5y_pct"] == pytest.approx(((150 / line["2020-03-31"]) ** (1 / 5) - 1) * 100, abs=0.01)
    assert midcap["return_5y_pct"] is None  # only three years of history

    assert [(p["regime_type"], p["start_date"], p["end_date"]) for p in body["periods"]] == [
        ("bear", "2019-03-01", "2021-06-01"),
        ("bull", "2021-06-01", "2023-06-01"),
        ("bear", "2023-06-01", "2024-06-03"),
        ("bull", "2024-06-03", None),
    ]
    assert body["periods"][0]["name"] == "Fall from Mar 2019 to Jun 2021"
    assert body["periods"][3]["name"] == "Rise since Jun 2024"
    assert body["periods"][0]["change_pct"] == pytest.approx(-30)
    # The midcap index began partway through the second period.
    assert [len(p["other_indices"]) for p in body["periods"]] == [0, 0, 1, 1]


def test_pulse_without_index_history_is_empty_not_an_error():
    body = client.get("/api/market/pulse").json()
    assert body["indices"] == []
    assert body["periods"] == []


def test_fund_page_uses_the_real_periods(nifty_500):
    db = SessionLocal()
    fund_id = db.query(Scheme.id).filter(Scheme.name == "Northbridge Bluechip Equity Fund").scalar()
    db.close()
    body = client.get(f"/api/funds/{fund_id}/market-regimes").json()
    assert "Nifty 500" in body["methodology_note"]
    # The fund's prices start in April 2021, near the end of the first fall.
    assert [r["fund_available"] for r in body["regimes"]] == [False, True, True, True]
    assert body["regimes"][0]["fund_return_pct"] is None
    assert body["regimes"][1]["market_change_pct"] == pytest.approx(100)


def _behaviour(nav, benchmark):
    period = market_pulse_service.MarketPeriod(
        1, "Rise since Jan 2024", "bull", date(2024, 1, 1), None, 10.0, date(2024, 12, 31)
    )
    return compute_regime_behavior(nav, benchmark, [period])["regimes"][0]


def test_running_period_compares_fund_and_benchmark_to_the_same_day():
    benchmark = _line({"2024-01-01": 100, "2024-12-27": 120, "2024-12-28": 200})
    result = _behaviour(_line({"2024-01-01": 100, "2024-12-27": 110}), benchmark)
    assert result["benchmark_return_pct"] == pytest.approx(20)
    assert result["excess_return_pct"] == pytest.approx(-10)


def test_fund_that_stopped_has_no_figure_for_the_running_period():
    result = _behaviour(_line({"2024-01-01": 100, "2024-06-01": 110}), None)
    assert result["fund_available"] is False
