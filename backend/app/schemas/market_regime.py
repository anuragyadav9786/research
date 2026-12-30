"""Response schemas for Market Pulse and each fund's Market-Cycle Behaviour."""
from __future__ import annotations

from datetime import date

from pydantic import BaseModel

from app.schemas.funds import DISCLAIMER

INDEX_METHODOLOGY_NOTE = (
    "Periods come from the Nifty 500 with dividends included. A fall is a drop of 15% or more from the "
    "last high, down to the lowest point. It ends once the index is up 25% from that low or back above the "
    "old high. A period still running is measured to the latest date we have."
)
SAMPLE_METHODOLOGY_NOTE = (
    "Market regimes in the current sample dataset are illustrative date windows "
    "derived from the Phase 2 synthetic seed data's own shape, not verified "
    "real-world market classifications. See docs/data-sources.md."
)


class MarketRegimeSummary(BaseModel):
    id: int
    name: str
    regime_type: str
    start_date: date
    end_date: date | None


class IndexReturns(BaseModel):
    name: str
    description: str
    as_of_date: date
    return_1m_pct: float | None
    return_1y_pct: float | None
    return_5y_pct: float | None  # per year


class IndexChange(BaseModel):
    name: str
    change_pct: float


class MarketPulsePeriod(BaseModel):
    name: str
    regime_type: str
    start_date: date
    end_date: date | None
    change_pct: float
    other_indices: list[IndexChange]


class MarketPulseResponse(BaseModel):
    indices: list[IndexReturns]
    periods: list[MarketPulsePeriod]
    market_index: str
    methodology_note: str
    disclaimer: str = DISCLAIMER


class RegimeBehavior(BaseModel):
    regime_name: str
    regime_type: str
    start_date: date
    end_date: date | None
    market_change_pct: float | None  # the Nifty 500 over the same period
    fund_available: bool
    fund_return_pct: float | None
    fund_volatility_pct: float | None
    fund_max_drawdown_pct: float | None
    benchmark_available: bool
    benchmark_return_pct: float | None
    excess_return_pct: float | None
    outperformed: bool | None
    summary: str


class MarketRegimeBehaviorResponse(BaseModel):
    regimes: list[RegimeBehavior]
    regimes_with_comparison: int
    regimes_outperformed: int
    methodology_note: str
    disclaimer: str = DISCLAIMER
