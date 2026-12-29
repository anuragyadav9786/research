"""Market-wide data, with no fund attached.

GET /api/market/pulse: index returns and past rises and falls.
GET /api/market/regimes: just the list of those periods. Fund-specific
behaviour within each regime is GET /api/funds/{id}/market-regimes in
app/api/funds.py, since that needs a NAV series to compare against.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.market_regime import MarketPulseResponse, MarketRegimeSummary
from app.services import market_pulse_service

router = APIRouter(prefix="/api/market", tags=["market"])


@router.get("/pulse", response_model=MarketPulseResponse)
def get_market_pulse(db: Session = Depends(get_db)) -> dict:
    return market_pulse_service.market_pulse(db)


@router.get("/regimes", response_model=list[MarketRegimeSummary])
def list_market_regimes(db: Session = Depends(get_db)) -> list[MarketRegimeSummary]:
    return [
        MarketRegimeSummary(
            id=r.id, name=r.name, regime_type=r.regime_type, start_date=r.start_date, end_date=r.end_date
        )
        for r in market_pulse_service.market_periods(db)[0]
    ]
