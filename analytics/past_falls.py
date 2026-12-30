"""Puts today's holdings through a past fall of the market.

Each holding's value today is taken as its value on the day the market began
to fall, then moved with that fund's own prices. It answers "what would this
mix have done", not "what did this investor's money do".
"""
from __future__ import annotations

from collections.abc import Hashable
from dataclasses import dataclass

import pandas as pd

# How far a price may be from a date and still stand for it: weekends,
# holidays, and prices published late.
MAX_EDGE_GAP = pd.Timedelta(days=14)


@dataclass(frozen=True)
class FallReplay:
    counted: dict[Hashable, float]  # holding -> its value on the lowest day
    not_counted: list[Hashable]  # no prices for the whole of the fall
    total: pd.Series  # combined value by day, from the start of the fall
    before: float
    low: float
    low_date: pd.Timestamp
    recovered_on: pd.Timestamp | None  # None if it never got back to `before`


def replay_fall(
    holdings: dict[Hashable, tuple[float, pd.Series]],
    start: pd.Timestamp,
    end: pd.Timestamp,
    next_fall: pd.Timestamp | None = None,
) -> FallReplay | None:
    """`holdings` maps a key to (value today, price series); `start` and `end`
    are the market's high and low. The holdings' own lowest day is looked for
    up to `next_fall`, since they may turn later than the market did, but a
    later fall must not be mistaken for this one. None if no holding has
    prices for the whole fall.
    """
    paths: dict[Hashable, pd.Series] = {}
    not_counted: list[Hashable] = []
    for key, (value, nav) in holdings.items():
        nav = nav.sort_index()
        upto_start, upto_end = nav.loc[:start], nav.loc[:end]
        if (
            upto_start.empty
            or start - upto_start.index[-1] > MAX_EDGE_GAP
            or end - upto_end.index[-1] > MAX_EDGE_GAP
            or upto_start.iloc[-1] <= 0
        ):
            not_counted.append(key)
            continue
        path = nav.loc[start:] / upto_start.iloc[-1] * value
        path.loc[start] = value  # `start` may be a day this fund has no price for
        paths[key] = path.sort_index()
    if not paths:
        return None

    by_day = pd.DataFrame(paths).sort_index().ffill()
    total = by_day.sum(axis=1)
    before = float(total.iloc[0])

    # The mix may be back above water before the next fall; anything after
    # that point is a different story.
    window = total.loc[: next_fall] if next_fall is not None else total
    back = window.loc[end:]
    back = back[(back >= before) & (back.index > end)]
    if not back.empty:
        window = window.loc[: back.index[0]]
    low_date = window.idxmin()
    after = total.loc[low_date:]
    recovered = after[after >= before]
    return FallReplay(
        counted={key: float(by_day.at[low_date, key]) for key in paths},
        not_counted=not_counted,
        total=total,
        before=before,
        low=float(total.loc[low_date]),
        low_date=low_date,
        recovered_on=recovered.index[0] if not recovered.empty else None,
    )
