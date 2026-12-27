"""First view of a fund: outside data is fetched without holding a database
connection, and benchmark figures only cover the fund's own dates."""
from datetime import date, timedelta

import pandas as pd
import pytest

import app.api.funds as funds_module
import data_pipeline.orchestration.lazy_benchmark_backfill as benchmark_module
import data_pipeline.orchestration.lazy_nav_backfill as nav_module
from app.core.database import SessionLocal, engine
from app.models.reference import Benchmark, Scheme, SchemeVariant
from app.repositories import fund_repository
from data_pipeline.sources.benchmarks.base import BenchmarkProviderError
from data_pipeline.sources.mfapi.client import MfApiFetchError


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.close()


def test_no_connection_is_held_while_fetching_navs(db, monkeypatch):
    held = []

    def fake_fetch(code):
        held.append(engine.pool.checkedout())
        raise MfApiFetchError("offline")

    monkeypatch.setattr(nav_module, "fetch_scheme_history", fake_fetch)
    variant = db.query(SchemeVariant).first()
    original = variant.amfi_code, variant.nav_history_backfilled_at
    variant.amfi_code, variant.nav_history_backfilled_at = "999999", None
    db.commit()
    try:
        nav_module.ensure_nav_history(db, variant)
        assert held == [0]
    finally:
        variant.amfi_code, variant.nav_history_backfilled_at = original
        db.commit()


def test_no_connection_is_held_while_fetching_index_history(db, monkeypatch):
    held = []

    class OfflineProvider:
        name = "NSE"
        served_benchmark_type = "TRI"

        def fetch_range(self, symbol, start, end):
            held.append(engine.pool.checkedout())
            raise BenchmarkProviderError("offline")

    monkeypatch.setattr(benchmark_module, "get_provider", lambda name: OfflineProvider())
    benchmark = Benchmark(name="Nifty First View Test TRI", provider="NSE", benchmark_type="TRI")
    db.add(benchmark)
    db.commit()
    try:
        benchmark_module.ensure_benchmark_history(db, benchmark, date(2026, 1, 1), date(2026, 2, 1))
        assert held == [0]
    finally:
        db.delete(benchmark)
        db.commit()


def test_index_history_is_trimmed_to_the_funds_own_dates():
    days = [pd.Timestamp(date(2026, 1, 1) + timedelta(days=i)) for i in range(10)]
    index_series = pd.Series(range(10), index=days, dtype=float)
    nav = pd.Series(1.0, index=days[4:8])

    assert list(fund_repository.within_nav_dates(index_series, nav).index) == days[4:8]
    assert len(fund_repository.within_nav_dates(index_series, pd.Series(dtype=float))) == 10


def test_category_benchmark_loads_the_funds_navs_first(db, monkeypatch):
    loaded = []
    monkeypatch.setattr(funds_module, "ensure_nav_history", lambda session, variant: loaded.append(variant.scheme_id))
    scheme = db.query(Scheme).filter(Scheme.name == "Northbridge Bluechip Equity Fund").first()

    funds_module.get_fund_category_benchmark(scheme.id, db)

    assert loaded == [scheme.id]
