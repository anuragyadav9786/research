"""What the "Test a mix of funds" page needs for one fund."""
from datetime import date

from pydantic import BaseModel


class MonthlyPrices(BaseModel):
    first_month: str | None  # "2013-01"; None when there is no usable price
    prices: list[float]  # the first price of each month, none missing


class MixHolding(BaseModel):
    id: int
    name: str
    industry: str | None
    size: str
    weight_pct: float


class MixFundResponse(MonthlyPrices):
    id: int
    name: str
    category: str
    history_pending: bool
    fee_pct: float | None
    holdings_date: date | None
    # True for a fund that mostly buys other funds, whose companies are unknown.
    holds_funds: bool
    holdings: list[MixHolding]
