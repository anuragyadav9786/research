"""Monthly prices for building a portfolio of funds and testing it on past dates.

One price a month is enough for that test and keeps what a browser downloads
small. The sums themselves (shares, one-time or monthly investing, best and
worst start) run in the visitor's browser, in frontend/src/lib/fundMix.ts.
"""
from __future__ import annotations

import pandas as pd

# Direct plans, the only ones shown, began then.
FIRST_DAY = pd.Timestamp("2013-01-01")

# Bigger than any true one-day move seen in the stored Indian funds (-14.4% on
# 23 March 2020). Some stored histories hold jumps that never happened: a
# dividend taken out of a growth price, or a changed face value.
FALSE_JUMP = 0.17
# A single wrong price: the next one is back within this much of the one before.
SPIKE_RETURN = 0.05
# A fund that starts later in a month than this begins with the next month.
LATEST_FIRST_DAY = 7
# A month is finished when its last price is at most this far from its end.
WEEKEND_DAYS = 2


def _without_spikes(prices: pd.Series) -> pd.Series:
    before, after = prices.shift(1), prices.shift(-1)
    spike = ((prices / before - 1).abs() > FALSE_JUMP) & ((after / before - 1).abs() < SPIKE_RETURN)
    return prices[~spike]


def _usable(prices: pd.Series) -> pd.Series:
    """Without single wrong prices, and from the last false jump on."""
    prices = _without_spikes(prices.loc[FIRST_DAY:])
    jumps = prices.index[(prices.pct_change().abs() > FALSE_JUMP).to_numpy()]
    return prices.loc[jumps[-1] :] if len(jumps) else prices


def _after_last_gap(monthly: pd.Series) -> pd.Series:
    months = monthly.index
    broken = [i for i in range(1, len(months)) if (months[i] - months[i - 1]).n > 1]
    return monthly.iloc[broken[-1] :] if broken else monthly


def month_start_prices(prices: pd.Series) -> pd.Series:
    """The first price of each month, by month, without gaps.

    Starts after the last false jump and after the last missing month, so every
    return worked out from the result is between two prices that belong together.
    Empty when nothing usable is left.
    """
    prices = _usable(prices)
    if prices.empty:
        return pd.Series(dtype=float)

    if prices.index[0].day > LATEST_FIRST_DAY:
        prices = prices.loc[prices.index[0] + pd.offsets.MonthBegin(1) :]
    monthly = prices.groupby(prices.index.to_period("M")).first()
    if monthly.empty:
        return pd.Series(dtype=float)
    return _after_last_gap(monthly)


def month_end_prices(prices: pd.Series) -> pd.Series:
    """The last price of each finished month, by month, without gaps.

    The change from one to the next is that month's bar on a fund page, which
    frontend/src/lib/fundGraph.ts works out by the same rules. The latest month
    counts once its prices reach its end, give or take a weekend.
    """
    prices = _usable(prices)
    if prices.empty:
        return pd.Series(dtype=float)
    monthly = prices.groupby(prices.index.to_period("M")).last()
    last_day = prices.index[-1]
    if last_day.days_in_month - last_day.day > WEEKEND_DAYS:
        monthly = monthly.iloc[:-1]
    return _after_last_gap(monthly) if len(monthly) else pd.Series(dtype=float)
