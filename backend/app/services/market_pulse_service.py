"""Index returns and past market rises and falls, from the stored index
history. Nothing here fetches anything: an index is shown once a fund that is
measured against it has been opened, which is what stores its history.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date

import pandas as pd
from sqlalchemy.orm import Session

from analytics.market_cycles import BEAR_THRESHOLD, MarketMove, market_moves
from analytics.returns import cagr, simple_return
from app.models.reference import Benchmark
from app.repositories import fund_repository, market_regime_repository
from app.schemas.market_regime import INDEX_METHODOLOGY_NOTE, SAMPLE_METHODOLOGY_NOTE

# The index whose rises and falls stand for "the market".
MARKET_INDEX = "Nifty 500 TRI"

# Stored benchmark name -> (name shown, what it holds). Shown in this order.
INDICES: dict[str, tuple[str, str]] = {
    "Nifty 500 TRI": ("Nifty 500", "The 500 largest companies: most of the market"),
    "Nifty 50 TRI": ("Nifty 50", "50 of the largest companies"),
    "Nifty 100 TRI": ("Nifty 100", "The 100 largest companies"),
    "Nifty LargeMidcap 250 TRI": ("Nifty LargeMidcap 250", "Half large companies, half mid-sized"),
    "Nifty Midcap 150 TRI": ("Nifty Midcap 150", "150 mid-sized companies"),
    "Nifty Smallcap 250 TRI": ("Nifty Smallcap 250", "250 small companies"),
}

# The longest run of days without trading that a date may be moved across.
MAX_DATE_SHIFT = pd.Timedelta(days=7)
# An index this far behind the newest one is no longer being updated.
MAX_INDEX_LAG = pd.Timedelta(days=30)


@dataclass(frozen=True)
class MarketPeriod:
    id: int
    name: str
    regime_type: str
    start_date: date
    end_date: date | None  # None while the period is still running
    change_pct: float
    data_until: date  # last index date used


# One entry per index, replaced when its stored history grows.
_series_cache: dict[int, tuple[tuple, pd.Series]] = {}
_periods_cache: dict[int, tuple[tuple, list[MarketPeriod]]] = {}


def _index_series(db: Session, benchmark_id: int, stored: tuple) -> pd.Series:
    cached = _series_cache.get(benchmark_id)
    if cached is None or cached[0] != stored:
        cached = (stored, fund_repository.get_benchmark_series(db, benchmark_id))
        _series_cache[benchmark_id] = cached
    return cached[1]


def _period(number: int, move: MarketMove) -> MarketPeriod:
    if move.rising:
        kind, regime_type = "Rise", "bull"
    else:
        kind = "Fall"
        regime_type = "bear" if round(move.change_pct, 2) <= -BEAR_THRESHOLD * 100 else "correction"
    when = (
        f"since {move.start_date:%b %Y}"
        if move.ongoing
        else f"from {move.start_date:%b %Y} to {move.end_date:%b %Y}"
    )
    return MarketPeriod(
        id=number,
        name=f"{kind} {when}",
        regime_type=regime_type,
        start_date=move.start_date,
        end_date=None if move.ongoing else move.end_date,
        change_pct=round(move.change_pct, 2),
        data_until=move.end_date,
    )


def _index_periods(db: Session) -> list[MarketPeriod]:
    row = db.query(Benchmark.id).filter(Benchmark.name == MARKET_INDEX).first()
    if row is None:
        return []
    stored = fund_repository.get_benchmark_date_range(db, row.id)
    if stored[0] is None:
        return []
    cached = _periods_cache.get(row.id)
    if cached is None or cached[0] != stored:
        moves = market_moves(_index_series(db, row.id, stored))
        cached = (stored, [_period(n, move) for n, move in enumerate(moves, start=1)])
        _periods_cache[row.id] = cached
    return cached[1]


def market_periods(db: Session) -> tuple[list, str]:
    """The market's past rises and falls, oldest first, and the note that says
    where they come from. Falls back to the `market_regimes` table, which only
    ever holds the labelled sample periods used in local development."""
    periods = _index_periods(db)
    if periods:
        return periods, INDEX_METHODOLOGY_NOTE
    stored = market_regime_repository.list_regimes(db)
    return stored, SAMPLE_METHODOLOGY_NOTE if stored else INDEX_METHODOLOGY_NOTE


def _value_on(series: pd.Series, day: pd.Timestamp) -> float | None:
    """The value on `day`, or on the last trading day shortly before it."""
    upto = series.loc[:day]
    if upto.empty or day - upto.index[-1] > MAX_DATE_SHIFT:
        return None
    return float(upto.iloc[-1])


def _return_pct(series: pd.Series, *, months: int) -> float | None:
    """Return over the last `months`; per year when longer than a year."""
    start = _value_on(series, series.index[-1] - pd.DateOffset(months=months))
    if start is None:
        return None
    end = float(series.iloc[-1])
    result = simple_return(start, end) if months <= 12 else cagr(start, end, months / 12)
    return round(result * 100, 2)


def _change_pct(series: pd.Series, start: date, end: date) -> float | None:
    first, last = _value_on(series, pd.Timestamp(start)), _value_on(series, pd.Timestamp(end))
    if first is None or last is None:
        return None
    return round(simple_return(first, last) * 100, 2)


def market_pulse(db: Session) -> dict:
    ids = dict(db.query(Benchmark.name, Benchmark.id).filter(Benchmark.name.in_(INDICES)).all())
    series_by_name: dict[str, pd.Series] = {}
    for name in INDICES:
        if name not in ids:
            continue
        stored = fund_repository.get_benchmark_date_range(db, ids[name])
        if stored[0] is not None:
            series_by_name[name] = _index_series(db, ids[name], stored)
    if series_by_name:
        newest = max(series.index[-1] for series in series_by_name.values())
        series_by_name = {n: s for n, s in series_by_name.items() if newest - s.index[-1] <= MAX_INDEX_LAG}

    periods = _index_periods(db)
    return {
        "indices": [
            {
                "name": INDICES[name][0],
                "description": INDICES[name][1],
                "as_of_date": series.index[-1].date(),
                "return_1m_pct": _return_pct(series, months=1),
                "return_1y_pct": _return_pct(series, months=12),
                "return_5y_pct": _return_pct(series, months=60),
            }
            for name, series in series_by_name.items()
        ],
        "periods": [
            {
                "name": period.name,
                "regime_type": period.regime_type,
                "start_date": period.start_date,
                "end_date": period.end_date,
                "change_pct": period.change_pct,
                "other_indices": [
                    {"name": INDICES[name][0], "change_pct": change}
                    for name, series in series_by_name.items()
                    if name != MARKET_INDEX
                    and (change := _change_pct(series, period.start_date, period.data_until)) is not None
                ],
            }
            for period in periods
        ],
        "market_index": INDICES[MARKET_INDEX][0],
        "methodology_note": INDEX_METHODOLOGY_NOTE,
    }
