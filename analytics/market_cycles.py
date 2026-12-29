"""Splits an index's history into past rises and falls of the market.

A fall is a drop of at least `FALL_THRESHOLD` from the index's last high. It
runs from that high to its lowest point, and counts as over once the index has
either gained `RISE_THRESHOLD` from the low or passed the old high. Requiring
a larger gain than drop keeps the short bounces inside a long fall (2008 had
several of over 20%) from being reported as separate rises.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date

import pandas as pd

FALL_THRESHOLD = 0.15
RISE_THRESHOLD = 0.25
# The usual dividing line between a "correction" and a "bear market".
BEAR_THRESHOLD = 0.20


@dataclass(frozen=True)
class MarketMove:
    rising: bool
    start_date: date
    end_date: date
    change_pct: float
    # Still running on the last date of the index history.
    ongoing: bool


def market_moves(index: pd.Series) -> list[MarketMove]:
    """Alternating rises and falls, oldest first.

    The move under way when the history begins is left out: it started before
    the first date, so its real start and size are unknown.
    """
    index = index.sort_index()
    if len(index) < 2:
        return []

    legs: list[tuple[bool, int, int]] = []  # rising, start position, end position
    values = [float(v) for v in index]
    rising = True
    high = low = leg_start = 0
    for i, value in enumerate(values):
        if rising:
            if value > values[high]:
                high = i
            elif value <= values[high] * (1 - FALL_THRESHOLD):
                legs.append((True, leg_start, high))
                rising, leg_start, low = False, high, i
        else:
            if value < values[low]:
                low = i
            elif value >= values[low] * (1 + RISE_THRESHOLD) or value > values[leg_start]:
                legs.append((False, leg_start, low))
                rising, leg_start, high = True, low, i
    # A rise under way runs to the last date; so does a fall, whose lowest
    # point may still be ahead.
    legs.append((rising, leg_start, len(values) - 1))

    return [
        MarketMove(
            rising=is_rise,
            start_date=index.index[start].date(),
            end_date=index.index[end].date(),
            change_pct=(values[end] / values[start] - 1) * 100,
            ongoing=position == len(legs) - 1,
        )
        for position, (is_rise, start, end) in enumerate(legs)
        if position > 0
    ]
