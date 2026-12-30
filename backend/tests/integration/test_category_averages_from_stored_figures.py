"""Category averages must read the daily job's stored figures, not reload
every peer's price history — which took many seconds on the live server."""
from datetime import date, timedelta

import pytest

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.models.reference import Scheme, SchemeVariant
from app.models.timeseries import AnalyticsRun, FundMetric
from app.repositories import fund_repository
from app.services import category_analytics_service as service

RATE = get_settings().risk_free_rate


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.rollback()
    session.close()


@pytest.fixture
def peers(db):
    """A seeded category's variant ids, with no stored figures to start."""
    for scheme in db.query(Scheme).all():
        variant = fund_repository.get_default_variant(db, scheme.id)
        if variant and not fund_repository.get_nav_series(db, variant.id).empty:
            break
    db.query(FundMetric).delete()
    db.commit()
    yield scheme.category, variant.id
    db.query(FundMetric).delete()
    db.query(AnalyticsRun).delete()
    db.commit()


def _averages(db, category):
    return service._category_averages(db, category, exclude_scheme_id=-1, risk_free_rate_annual=RATE)


def _store(db, variant_id, calc_date, version="v0.0.1", **figures):
    db.add_all(
        FundMetric(scheme_variant_id=variant_id, metric_name=n, value=v, calc_date=calc_date, analytics_version=version)
        for n, v in figures.items()
    )
    db.commit()


def test_stored_figures_give_the_same_averages_without_reading_prices(db, peers, monkeypatch):
    from data_pipeline.orchestration.precompute_metrics import run_precompute

    category, _ = peers
    live = _averages(db, category)
    assert live["available"] and live["avg_volatility_pct"] is not None
    run_precompute(db)

    def no_reading(*_):
        raise AssertionError("read a peer's price history")

    monkeypatch.setattr(service.fund_repository, "get_nav_series", no_reading)
    assert _averages(db, category) == pytest.approx(live)


def test_newest_stored_figure_wins_whatever_its_version(db, peers):
    category, variant_id = peers
    ids = fund_repository.get_default_variant_ids(db, [s.id for s in db.query(Scheme).all()])
    today = date.today()
    for v in ids:
        _store(db, v, today - timedelta(days=1), volatility_pct=99.0)
        _store(db, v, today, version="v0.0.2", volatility_pct=10.0)
    result = _averages(db, category)
    assert result["avg_volatility_pct"] == pytest.approx(10.0)
    assert result["avg_cagr_3y_pct"] is None


def test_default_variant_ids_match_the_single_fund_choice(db):
    scheme_ids = [s for (s,) in db.query(SchemeVariant.scheme_id).distinct()]
    expected = {fund_repository.get_default_variant(db, s).id for s in scheme_ids}
    assert set(fund_repository.get_default_variant_ids(db, scheme_ids)) == expected
    assert fund_repository.get_default_variant_ids(db, []) == []
