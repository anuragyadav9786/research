"""What the funds on an uploaded statement would have done in the market's
last few falls, in rupees. Uses the price histories the statement upload has
already loaded, so it makes no request of its own and stores nothing.
"""
from __future__ import annotations

from dataclasses import dataclass

import pandas as pd

from analytics.past_falls import FallReplay, replay_fall

# Older falls predate most funds: Direct plans only began in January 2013.
MAX_FALLS = 3
MAX_POINTS = 120
# Shown after the recovery, so the chart does not end on the marker.
TAIL = pd.Timedelta(days=21)
_FALL_TYPES = {"bear", "correction"}


@dataclass(frozen=True)
class Holding:
    fund_id: int
    scheme_name: str
    isin: str
    value: float
    nav: pd.Series


def _points(replay: FallReplay) -> list[dict]:
    total = replay.total
    if replay.recovered_on is not None:
        total = total.loc[: replay.recovered_on + TAIL]
    step = max(1, -(-len(total) // MAX_POINTS))
    keep = set(total.index[::step]) | {total.index[-1], replay.low_date}
    if replay.recovered_on is not None:
        keep.add(replay.recovered_on)
    return [{"date": day.date(), "value": round(float(total.loc[day]), 2)} for day in sorted(keep)]


def _identity(holding: Holding) -> dict:
    return {"fund_id": holding.fund_id, "scheme_name": holding.scheme_name, "isin": holding.isin}


def build_past_falls(holdings: list[Holding], periods: list) -> list[dict]:
    """The latest finished falls, oldest first. `periods` is
    market_pulse_service.market_periods()'s list. A fall that none of the
    funds has prices for is left out."""
    falls = sorted((p for p in periods if p.regime_type in _FALL_TYPES), key=lambda p: p.start_date)
    by_key = {n: (h.value, h.nav) for n, h in enumerate(holdings) if h.value > 0 and not h.nav.empty}

    results = []
    for position, fall in enumerate(falls):
        if fall.end_date is None or not by_key:
            continue  # still falling: its lowest point is not known yet
        later = falls[position + 1] if position + 1 < len(falls) else None
        replay = replay_fall(
            by_key,
            pd.Timestamp(fall.start_date),
            pd.Timestamp(fall.end_date),
            pd.Timestamp(later.start_date) if later else None,
        )
        if replay is None:
            continue
        results.append(
            {
                "market_start_date": fall.start_date,
                "market_end_date": fall.end_date,
                "value_before": round(replay.before, 2),
                "value_low": round(replay.low, 2),
                "low_date": replay.low_date.date(),
                "recovered_on": replay.recovered_on.date() if replay.recovered_on is not None else None,
                "points": _points(replay),
                "funds": [
                    {**_identity(holdings[n]), "value_before": round(holdings[n].value, 2), "value_low": round(low, 2)}
                    for n, low in sorted(replay.counted.items(), key=lambda item: item[1] - holdings[item[0]].value)
                ],
                "not_counted": [
                    {**_identity(holdings[n]), "value": round(holdings[n].value, 2)} for n in replay.not_counted
                ],
            }
        )
    return results[-MAX_FALLS:]
