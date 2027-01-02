"""Market-wide data, with no fund attached.

GET /api/market/pulse: index returns and past rises and falls.
GET /api/market/index-months: the Nifty 500 by month, for testing a mix of funds.
GET /api/market/regimes: just the list of those periods. Fund-specific
behaviour within each regime is GET /api/funds/{id}/market-regimes in
app/api/funds.py, since that needs a NAV series to compare against.
"""
from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from analytics.fund_mix import FIRST_DAY
from app.core.database import get_db
from app.models.reference import Benchmark
from app.repositories import fund_repository
from app.schemas.fund_mix import MonthlyPrices
from app.schemas.market_regime import MarketPulseResponse, MarketRegimeSummary
from app.services import fund_mix_service, market_pulse_service
from data_pipeline.orchestration.lazy_benchmark_backfill import ensure_benchmark_history

router = APIRouter(prefix="/api/market", tags=["market"])


@router.get("/pulse", response_model=MarketPulseResponse)
def get_market_pulse(db: Session = Depends(get_db)) -> dict:
    return market_pulse_service.market_pulse(db)


@router.get("/index-months", response_model=MonthlyPrices)
def get_index_months(db: Session = Depends(get_db)) -> dict:
    index = db.query(Benchmark).filter(Benchmark.name == market_pulse_service.MARKET_INDEX).first()
    if index is None:
        return {"first_month": None, "prices": [], "month_ends": {"first_month": None, "prices": []}}
    index_id = index.id
    # The same top-up a fund measured against this index triggers when opened.
    ensure_benchmark_history(db, index, FIRST_DAY.date(), date.today())
    return fund_mix_service.index_months(fund_repository.get_benchmark_series(db, index_id))


@router.get("/regimes", response_model=list[MarketRegimeSummary])
def list_market_regimes(db: Session = Depends(get_db)) -> list[MarketRegimeSummary]:
    return [
        MarketRegimeSummary(
            id=r.id, name=r.name, regime_type=r.regime_type, start_date=r.start_date, end_date=r.end_date
        )
        for r in market_pulse_service.market_periods(db)[0]
    ]
