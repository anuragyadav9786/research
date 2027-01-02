"""Growth between two prices of a fund whose units may have been split.

When a fund house changes the face value of a unit, say from Rs 1,000 to
Rs 100, everyone gets ten units for each one they had and the price falls to a
tenth overnight. Nobody gains or loses, but comparing the two prices says the
fund lost 90%. The reverse also happens (Rs 100 to Rs 1,000).
"""
from __future__ import annotations

import math

import pandas as pd

# The furthest a fund's price can have moved, over any period up to 5 years,
# before the move is checked for a split. The best real 5-year growth on record
# here is just under five times the starting price, and no fund has lost more
# than about a third. A split moves the price ten times or more.
LEAST_RATIO = 0.4
MOST_RATIO = 6.0
# Face values are 10, 100 or 1,000, so a split is by a power of ten. The
# fund's own move on that day comes on top of it.
SPLIT_TOLERANCE = 0.05


def is_believable(ratio: float) -> bool:
    """Whether new price / old price can be the fund's real growth."""
    return LEAST_RATIO <= ratio <= MOST_RATIO


def _split_steps(prices: pd.Series) -> pd.Series:
    """For each price, what a split on that day multiplied it by: 1.0 on every
    ordinary day."""
    steps = pd.Series(1.0, index=prices.index)
    change = (prices / prices.shift(1)).to_numpy()
    for i in range(1, len(change)):
        # Far cheaper than taking a logarithm for every ordinary day.
        if 0.5 < change[i] < 2 or not change[i] > 0:
            continue
        step = 10.0 ** round(math.log10(change[i]))
        if step != 1 and abs(change[i] / step - 1) <= SPLIT_TOLERANCE:
            steps.iloc[i] = step
    return steps


def split_factor(prices: pd.Series) -> float:
    """What the splits inside these daily prices multiplied the price by: 0.1
    after one unit became ten, 1.0 without any split."""
    return float(_split_steps(prices).prod())


def in_todays_units(prices: pd.Series) -> pd.Series:
    """The same prices as if every split had already happened on the first day,
    so that growth between any two of them is the fund's own. The latest price
    never changes."""
    steps = _split_steps(prices)
    if (steps == 1.0).all():
        return prices
    so_far = steps.cumprod()
    return prices * (so_far.iloc[-1] / so_far)
