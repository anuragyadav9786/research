"""Upside and downside capture ratios versus a benchmark.

Both ratios compare the *average month*, not the total: monthly returns,
split by whether the benchmark rose or fell, then the geometric average
of each side. That is the usual published method (Morningstar's, for one).

Never go back to compounding every matching period into one total. Losses
compound towards -100%, so over a long history the fund and the benchmark
both end up near -100% and every fund's downside capture reads about 100%
however well it held up; gains compound without limit, which distorts
upside capture just as badly.
"""
from __future__ import annotations

import pandas as pd

# A ratio of a handful of months is noise (two mildly bad months can give
# 300% or -40%). One year is the shortest period these are usually quoted for.
MIN_MONTHS = 12

# How far before the end of a month its last shared price may fall and
# still stand for the month-end. Covers weekends and holiday clusters; a
# month still in progress, or one cut short by missing data, is left out.
_MONTH_END_TOLERANCE_DAYS = 7


def _monthly_returns(fund: pd.Series, benchmark: pd.Series) -> pd.DataFrame:
    """Calendar-month returns of both series, measured between the same
    dates. A month counts only if it and the month before it both have a
    usable month-end price, so no return ever spans a gap in the data."""
    levels = pd.concat([fund.rename("fund"), benchmark.rename("benchmark")], axis=1, sort=True).dropna()
    if levels.empty:
        return levels
    dates = pd.DatetimeIndex(levels.index)
    months = dates.to_period("M")
    is_last_of_month = ~months.duplicated(keep="last")
    days_to_month_end = months.end_time.normalize() - dates.normalize()
    month_ends = levels[is_last_of_month & (days_to_month_end <= pd.Timedelta(days=_MONTH_END_TOLERANCE_DAYS))]
    if month_ends.empty:
        return month_ends
    month_ends.index = pd.DatetimeIndex(month_ends.index).to_period("M")
    every_month = pd.period_range(month_ends.index[0], month_ends.index[-1], freq="M")
    return month_ends.reindex(every_month).pct_change(fill_method=None).dropna()


def _geometric_mean(returns: pd.Series) -> float:
    """Average return per period: prod(1+r) ** (1/n) - 1."""
    return float((1.0 + returns).prod() ** (1.0 / len(returns)) - 1.0)


def _capture_ratio(fund: pd.Series, benchmark: pd.Series, upside: bool) -> float | None:
    monthly = _monthly_returns(fund, benchmark)
    if len(monthly) < MIN_MONTHS:
        return None
    subset = monthly[monthly["benchmark"] > 0 if upside else monthly["benchmark"] < 0]
    if subset.empty:
        return None
    return _geometric_mean(subset["fund"]) / _geometric_mean(subset["benchmark"]) * 100.0


def upside_capture(fund: pd.Series, benchmark: pd.Series) -> float | None:
    """Upside Capture Ratio.

    Input: date-indexed price levels (NAV and index value), not returns.

    Definition: how much of the benchmark's gain the fund earned in an
    average month when the benchmark rose.

    Formula: [geometric mean(fund returns in benchmark-up months) /
              geometric mean(benchmark returns in those months)] * 100

    Interpretation: 100 = matched the benchmark's rises exactly; >100 =
    rose more; <100 = lagged. Negative = lost money, on average, in months
    when the benchmark rose.

    Limitations: None (not 0 or an error) with fewer than MIN_MONTHS
    shared complete months, or if the benchmark had no up month in them.
    Covers the whole shared history, so two funds of different ages are
    measured over different markets.
    """
    return _capture_ratio(fund, benchmark, upside=True)


def downside_capture(fund: pd.Series, benchmark: pd.Series) -> float | None:
    """Downside Capture Ratio.

    Input: date-indexed price levels (NAV and index value), not returns.

    Definition: how much of the benchmark's fall the fund took in an
    average month when the benchmark fell.

    Formula: [geometric mean(fund returns in benchmark-down months) /
              geometric mean(benchmark returns in those months)] * 100

    Interpretation: 100 = fell exactly as much as the benchmark; <100 =
    fell less; >100 = fell more. Negative = gained, on average, in months
    when the benchmark fell.

    Limitations: same as `upside_capture`.
    """
    return _capture_ratio(fund, benchmark, upside=False)


def months_ahead(fund: pd.Series, benchmark: pd.Series) -> dict | None:
    """How often the fund beat its benchmark, month by month, split by
    whether the benchmark rose or fell.

    Input: date-indexed price levels (NAV and index value), not returns.

    Definition: over the same complete calendar months the capture ratios
    use, count the months the benchmark rose and the months it fell, and in
    how many of each the fund's return was higher than the benchmark's. In a
    falling month that includes simply losing less.

    Limitations: None with fewer than MIN_MONTHS shared complete months. A
    month in which the benchmark did not move is in neither count. Counts
    how often, not by how much.
    """
    monthly = _monthly_returns(fund, benchmark)
    if len(monthly) < MIN_MONTHS:
        return None
    rose, fell = monthly["benchmark"] > 0, monthly["benchmark"] < 0
    ahead = monthly["fund"] > monthly["benchmark"]
    return {
        "up_months": int(rose.sum()),
        "up_months_ahead": int((rose & ahead).sum()),
        "down_months": int(fell.sum()),
        "down_months_ahead": int((fell & ahead).sum()),
    }
