"""Category averages: the same three years for every fund, taken from the
daily jobs' stored figures, and left out when too few funds qualify."""
from datetime import date, timedelta

import pandas as pd
import pytest

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.models.reference import Scheme, SchemeVariant
from app.models.timeseries import AnalyticsRun, DataSource, FundMetric, FundPeriodReturn
from app.repositories import fund_repository
from app.services import category_analytics_service as service
from app.services import fund_analytics_service

RATE = get_settings().risk_free_rate
TODAY = date.today()


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.rollback()
    for table in (FundMetric, AnalyticsRun, FundPeriodReturn):
        session.query(table).delete()
    session.commit()
    session.close()


@pytest.fixture
def equity(db, monkeypatch):
    """The seeded equity funds, compared as one category ("Equity" is part
    of each one's own category), with nothing stored."""
    for table in (FundMetric, FundPeriodReturn):
        db.query(table).delete()
    db.commit()
    schemes = db.query(Scheme).filter(Scheme.category.ilike("%Equity%")).order_by(Scheme.id).all()
    assert len(schemes) == 3, "requires the seed data"
    schemes[0].category = "Equity"  # never committed
    monkeypatch.setattr(service, "MIN_FUNDS_FOR_AVERAGE", 2)
    monkeypatch.setattr(db, "commit", db.flush)
    return schemes


def _store(db, scheme, calc_date=TODAY, version="v0.0.1", **figures):
    variant = fund_repository.get_default_variant(db, scheme.id)
    db.add_all(
        FundMetric(scheme_variant_id=variant.id, metric_name=n, value=v, calc_date=calc_date, analytics_version=version)
        for n, v in figures.items()
    )
    db.flush()


def _context(db, scheme):
    return service.compute_fund_context(db, scheme, risk_free_rate_annual=RATE)


def test_a_fund_and_its_peers_are_compared_over_the_same_three_years(db, equity):
    from data_pipeline.orchestration.precompute_metrics import run_precompute

    run_precompute(db)
    result = _context(db, equity[0])

    def three_year_fall(scheme):
        nav = fund_repository.get_nav_series(db, fund_repository.get_default_variant(db, scheme.id).id)
        start = nav.index[-1] - pd.Timedelta(days=round(3 * 365.25))
        assert nav.index[0] < start  # the seed is longer, so the window matters
        return fund_analytics_service.compute_drawdown(nav.loc[start:])["max_drawdown_pct"]

    peers = [three_year_fall(s) for s in equity[1:]]
    assert result["covers_three_years"] is True
    assert result["risk_funds_included"] == 2
    assert result["fund_max_drawdown_pct"] == pytest.approx(three_year_fall(equity[0]))
    assert result["avg_max_drawdown_pct"] == pytest.approx(sum(peers) / 2, abs=1e-3)


def test_too_few_funds_means_no_average(db, equity, monkeypatch):
    monkeypatch.setattr(service, "MIN_FUNDS_FOR_AVERAGE", 3)
    for peer in equity[1:]:
        _store(db, peer, max_drawdown_3y_pct=-20.0, volatility_3y_pct=12.0)
    result = _context(db, equity[0])
    assert result["avg_max_drawdown_pct"] is None
    assert result["avg_volatility_pct"] is None
    assert result["risk_funds_included"] == 2
    assert result["reason"] == "too_few_funds"


def test_figures_over_a_funds_whole_history_are_not_averaged(db, equity):
    for peer in equity[1:]:
        _store(db, peer, max_drawdown_pct=-3.0, volatility_pct=2.0)
    result = _context(db, equity[0])
    assert result["avg_max_drawdown_pct"] is None
    assert result["avg_volatility_pct"] is None


def test_growth_average_uses_the_daily_growth_figures_as_yearly_rates(db, equity):
    source = db.query(DataSource).first()
    for peer, yearly in zip(equity[1:], (1.10, 1.20)):
        db.add(
            FundPeriodReturn(
                scheme_variant_id=fund_repository.get_variant(db, peer.id, "direct", "growth").id,
                period="3y", return_pct=(yearly**3 - 1) * 100,
                as_of_date=TODAY, anchor_date=TODAY - timedelta(days=1096), source_id=source.id,
            )
        )
    db.flush()
    result = _context(db, equity[0])
    assert result["avg_cagr_3y_pct"] == pytest.approx(15.0, abs=0.02)
    assert result["growth_funds_included"] == 2


def test_newest_stored_figure_wins_whatever_its_version(db, equity):
    for peer in equity[1:]:
        _store(db, peer, TODAY - timedelta(days=1), volatility_3y_pct=99.0)
        _store(db, peer, version="v0.0.2", volatility_3y_pct=10.0)
    assert _context(db, equity[0])["avg_volatility_pct"] == pytest.approx(10.0)


def test_a_young_fund_gets_no_category_average_and_its_own_benchmark_period(db, equity, monkeypatch):
    for peer in equity[1:]:
        _store(db, peer, max_drawdown_3y_pct=-20.0, volatility_3y_pct=12.0)
    whole = fund_repository.get_nav_series
    monkeypatch.setattr(service.fund_repository, "get_nav_series", lambda *a: whole(*a).iloc[-200:])
    result = _context(db, equity[0])
    assert result["covers_three_years"] is False
    assert result["avg_max_drawdown_pct"] is None
    assert result["fund_max_drawdown_pct"] is not None
    assert result["benchmark_max_drawdown_pct"] is not None


def test_a_benchmark_that_starts_late_is_not_compared(db, equity, monkeypatch):
    whole = fund_repository.get_benchmark_series
    monkeypatch.setattr(service.fund_repository, "get_benchmark_series", lambda *a: whole(*a).iloc[-200:])
    result = _context(db, equity[0])
    assert result["benchmark_max_drawdown_pct"] is None
    assert result["benchmark_reason"] is None  # the page says "Insufficient history"


def test_default_variant_ids_match_the_single_fund_choice(db):
    scheme_ids = [s for (s,) in db.query(SchemeVariant.scheme_id).distinct()]
    expected = {fund_repository.get_default_variant(db, s).id for s in scheme_ids}
    assert set(fund_repository.get_default_variant_ids(db, scheme_ids)) == expected
    assert fund_repository.get_default_variant_ids(db, []) == []
