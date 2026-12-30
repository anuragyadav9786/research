"""Bridges the deterministic analytics engine (analytics/, repo root) to
the API layer's response shapes.

This is the only place that decides *how* a metric is presented (rounding,
percentage conversion, "insufficient data" fallbacks) — analytics/ itself
stays pure and reusable, app/api/funds.py stays a thin HTTP layer.

Every function here returns plain dicts shaped to match the corresponding
Pydantic schema in app/schemas/funds.py, and never raises for "not enough
data" — that's reported as an explicit `available: False` / reason field,
consistent with how the analytics functions themselves prefer None over a
fabricated number.
"""
from __future__ import annotations

from datetime import date

import pandas as pd

from analytics.alpha_beta import annualize_return
from analytics.alpha_beta import beta as compute_beta
from analytics.alpha_beta import jensen_alpha
from analytics.capture_ratio import downside_capture, months_ahead, upside_capture
from analytics.drawdown import max_drawdown
from analytics.investment_value import lumpsum_value, sip_value
from analytics.returns import cagr_for_window, returns_series
from analytics.risk import annualized_volatility, downside_deviation, sharpe_ratio, sortino_ratio
from analytics.rolling_returns import (
    benchmark_consistency,
    nearest_rolling_start_on_or_before,
    rolling_return_distribution,
    rolling_returns,
    rolling_window_end_date,
)

RETURN_WINDOWS_YEARS = {"1y": 1, "3y": 3, "5y": 5, "7y": 7, "10y": 10}
MIN_OBSERVATIONS_FOR_RISK = 2

# A real production bug: HDFC Flexi Cap Fund's NAV history had a
# genuine 1,095-day hole, and its 1Y and 3Y windows both silently
# resolved to the exact same post-gap start date (both targets fell
# inside the hole) -- producing two identical, misleading CAGR figures
# dressed up as different periods. lazy_nav_backfill.py now detects and
# repairs a real gap on each fund view, but this is deliberate defense
# in depth for whatever window remains before a repair lands (cooldown,
# a network failure, or a call path that doesn't trigger lazy backfill
# at all -- e.g. category/discovery aggregates): if the actual resolved
# start date lands this many days or more after what was targeted, a
# real gap sits between them -- never show a return computed across an
# unexplained hole. Matches lazy_nav_backfill.py's own
# _GAP_THRESHOLD_DAYS (even India's longest market-holiday clusters run
# well under this).
_MAX_PLAUSIBLE_WINDOW_SLIPPAGE_DAYS = 20

# Rolling-return bar chart (see compute_rolling_return_series): two
# independent axes, matching the request in plain terms — "3-month rolling
# return, plotted over the last 1 year" — rather than one flat list of
# window choices.
ROLLING_SERIES_WINDOWS_YEARS = {"1m": 1 / 12, "3m": 0.25, "6m": 0.5, "1y": 1.0}
ROLLING_SERIES_LOOKBACK_YEARS = {"1y": 1, "3y": 3, "5y": 5, "10y": 10}
# A bar per NAV date over a 10-year lookback would be thousands of
# illegible slivers, so the shown points are downsampled — but evenly to
# a flat cap regardless of `window` made every window length look like
# the same chart at a given lookback (e.g. "1 Month" and "3 Month" over
# "1 Year" both landed near MAX_ROLLING_SERIES_POINTS, since both start
# from the same ~252 daily observations): picking a different window
# visibly changed each bar's VALUE but not the chart's shape, which read
# as the control "not doing anything." Sampling cadence is now targeted
# to roughly lookback/window bars (e.g. a 1-month window over a 1-year
# lookback aims for ~12 bars, one per month) — still genuine overlapping
# rolling returns, just shown at a cadence that scales with the chosen
# window the way the control implies, clamped to a sane range so neither
# a long window over a short lookback (too few bars to read as a chart)
# nor a short window over a long lookback (still thousands of slivers)
# breaks it.
MIN_ROLLING_SERIES_POINTS = 3
MAX_ROLLING_SERIES_POINTS = 60


def series_to_points(series: pd.Series) -> list[dict]:
    """Serialize a date-indexed NAV/benchmark series for the raw
    nav-history endpoint. No analytics — a straight data feed for charts."""
    return [{"date": _to_date(idx), "value": round(float(v), 4)} for idx, v in series.items()]


def _to_date(value) -> date | None:
    if value is None:
        return None
    return pd.Timestamp(value).date()


def _resolve_return_window(
    nav: pd.Series, end_date, earliest_nav_date, years: float, nav_history_backfilled: bool
) -> tuple[pd.Timestamp | None, str | None, pd.Timestamp | None]:
    """The actual NAV start date for a `years`-long window ending at
    `end_date`, or (None, reason, earliest_nav_date_if_relevant) if the
    window isn't available — shared by compute_returns (percentage CAGR)
    and compute_investment_value (rupee-terms lumpsum/SIP value), so both
    report the exact same window and the exact same scheme_too_young vs.
    insufficient_history vs. data_gap distinction from one place."""
    target_start = end_date - pd.Timedelta(days=round(years * 365.25))
    if target_start < earliest_nav_date:
        if nav_history_backfilled:
            return None, "scheme_too_young", earliest_nav_date
        return None, "insufficient_history", None
    window_nav = nav.loc[target_start:end_date]
    if window_nav.empty or len(window_nav) < 2:
        return None, "insufficient_history", None
    actual_start = window_nav.index[0]
    if (actual_start - target_start).days >= _MAX_PLAUSIBLE_WINDOW_SLIPPAGE_DAYS:
        return None, "data_gap", None
    return actual_start, None, None


def compute_returns(nav: pd.Series, nav_history_backfilled: bool = False) -> dict:
    """`nav_history_backfilled` should reflect whether this variant's full
    NAV history has already been pulled from mfapi.in
    (SchemeVariant.nav_history_backfilled_at is set) — see
    lazy_nav_backfill.py. It's what lets an unavailable window be reported
    as "scheme_too_young" (we've confirmed there's no earlier NAV to find)
    rather than the more conservative "insufficient_history" (we haven't
    finished checking, so we can't yet tell the two apart). Callers that
    don't have a variant on hand (category/discovery aggregates) can omit
    it — every unavailable window then reads "insufficient_history", the
    same behaviour this function always had.

    Note "scheme_too_young" is never a fabricated legal launch date — see
    ReturnWindow.earliest_nav_date's docstring in app/schemas/funds.py."""
    if nav.empty:
        return {
            "as_of_date": None,
            "windows": {
                label: {"available": False, "cagr_pct": None, "start_date": None, "end_date": None,
                        "reason": "no_nav_history", "earliest_nav_date": None}
                for label in RETURN_WINDOWS_YEARS
            },
        }

    nav = nav.sort_index()
    end_date = nav.index[-1]
    earliest_nav_date = nav.index[0]
    windows = {}
    for label, years in RETURN_WINDOWS_YEARS.items():
        window_start, reason, earliest = _resolve_return_window(nav, end_date, earliest_nav_date, years, nav_history_backfilled)
        if window_start is None:
            windows[label] = {
                "available": False, "cagr_pct": None, "start_date": None, "end_date": None,
                "reason": reason, "earliest_nav_date": _to_date(earliest),
            }
            continue
        cagr_value = cagr_for_window(nav, window_start, end_date)
        if cagr_value is None:
            windows[label] = {
                "available": False, "cagr_pct": None, "start_date": None, "end_date": None,
                "reason": "insufficient_history", "earliest_nav_date": None,
            }
        else:
            windows[label] = {
                "available": True,
                "cagr_pct": round(cagr_value * 100, 4),
                "start_date": _to_date(window_start),
                "end_date": _to_date(end_date),
                "reason": None,
                "earliest_nav_date": None,
            }

    return {"as_of_date": _to_date(end_date), "windows": windows}


def compute_investment_value(
    nav: pd.Series,
    lumpsum_amount: float | None,
    sip_amount: float | None,
    sip_frequency: str | None,
    nav_history_backfilled: bool = False,
) -> dict:
    """Per RETURN_WINDOWS_YEARS window, the rupee value today of an
    optional lumpsum invested at the window's start plus an optional SIP
    contributed at `sip_frequency` throughout it — the amount-terms
    counterpart to compute_returns' percentage figures, sharing the exact
    same window boundaries via _resolve_return_window so the two never
    disagree about what "the 3-year window" means for this fund.

    At least one of lumpsum_amount/sip_amount is expected to be set (the
    API layer enforces this); if both are None every window comes back
    unavailable with reason="no_investment_specified" rather than a
    meaningless zero.
    """
    empty_window = {
        "available": False, "reason": None, "start_date": None, "end_date": None, "earliest_nav_date": None,
        "lumpsum_invested": None, "lumpsum_value": None,
        "sip_invested": None, "sip_value": None, "sip_installments": None,
        "total_value": None,
    }

    if lumpsum_amount is None and sip_amount is None:
        return {
            "as_of_date": None,
            "windows": {label: {**empty_window, "reason": "no_investment_specified"} for label in RETURN_WINDOWS_YEARS},
        }

    if nav.empty:
        return {
            "as_of_date": None,
            "windows": {label: {**empty_window, "reason": "no_nav_history"} for label in RETURN_WINDOWS_YEARS},
        }

    nav = nav.sort_index()
    end_date = nav.index[-1]
    earliest_nav_date = nav.index[0]
    windows = {}
    for label, years in RETURN_WINDOWS_YEARS.items():
        window_start, reason, earliest = _resolve_return_window(nav, end_date, earliest_nav_date, years, nav_history_backfilled)
        if window_start is None:
            windows[label] = {**empty_window, "reason": reason, "earliest_nav_date": _to_date(earliest)}
            continue

        lumpsum_val = None
        if lumpsum_amount is not None:
            lumpsum_val = lumpsum_value(nav, window_start, end_date, lumpsum_amount)

        sip_val = sip_invested = sip_installments = None
        if sip_amount is not None and sip_frequency is not None:
            sip_result = sip_value(nav, window_start, end_date, sip_amount, sip_frequency)
            if sip_result is not None:
                sip_val = sip_result["value"]
                sip_invested = sip_result["invested_amount"]
                sip_installments = sip_result["installments"]

        if lumpsum_val is None and sip_val is None:
            windows[label] = {**empty_window, "reason": "insufficient_history"}
            continue

        total_value = (lumpsum_val or 0.0) + (sip_val or 0.0)
        windows[label] = {
            "available": True,
            "reason": None,
            "start_date": _to_date(window_start),
            "end_date": _to_date(end_date),
            "earliest_nav_date": None,
            "lumpsum_invested": round(lumpsum_amount, 2) if lumpsum_val is not None else None,
            "lumpsum_value": round(lumpsum_val, 2) if lumpsum_val is not None else None,
            "sip_invested": round(sip_invested, 2) if sip_invested is not None else None,
            "sip_value": round(sip_val, 2) if sip_val is not None else None,
            "sip_installments": sip_installments,
            "total_value": round(total_value, 2),
        }

    return {"as_of_date": _to_date(end_date), "windows": windows}


NO_MONTH_COUNTS = {"up_months": None, "up_months_ahead": None, "down_months": None, "down_months_ahead": None}


def compute_risk(nav: pd.Series, benchmark: pd.Series | None, risk_free_rate_annual: float) -> dict:
    fund_returns = returns_series(nav)
    if len(fund_returns) < MIN_OBSERVATIONS_FOR_RISK:
        return {
            "available": False, "reason": "insufficient_history", "observations_used": len(fund_returns),
            "risk_free_rate_pct": round(risk_free_rate_annual * 100, 4),
            "volatility_pct": None, "downside_deviation_pct": None,
            "sharpe_ratio": None, "sortino_ratio": None,
            "upside_capture_pct": None, "downside_capture_pct": None,
            "beta": None, "jensen_alpha_pct": None,
            **NO_MONTH_COUNTS,
        }

    volatility = annualized_volatility(fund_returns)
    downside_dev = downside_deviation(fund_returns)

    try:
        sharpe = sharpe_ratio(fund_returns, risk_free_rate_annual)
    except ValueError:
        sharpe = None
    try:
        sortino = sortino_ratio(fund_returns, risk_free_rate_annual)
    except ValueError:
        sortino = None

    month_counts = NO_MONTH_COUNTS
    upside_cap = downside_cap = fund_beta = jensen_alpha_pct = None
    if benchmark is not None and not benchmark.empty:
        bench_returns = returns_series(benchmark)
        upside_cap = upside_capture(nav, benchmark)
        downside_cap = downside_capture(nav, benchmark)
        month_counts = months_ahead(nav, benchmark) or NO_MONTH_COUNTS
        try:
            fund_beta = compute_beta(fund_returns, bench_returns)
            fund_ann = annualize_return(fund_returns)
            bench_ann = annualize_return(bench_returns)
            jensen_alpha_pct = round(
                jensen_alpha(fund_ann, bench_ann, risk_free_rate_annual, fund_beta) * 100, 4
            )
        except ValueError:
            fund_beta = None
            jensen_alpha_pct = None

    return {
        "available": True,
        "reason": None,
        "observations_used": len(fund_returns),
        "risk_free_rate_pct": round(risk_free_rate_annual * 100, 4),
        "volatility_pct": round(volatility * 100, 4),
        "downside_deviation_pct": round(downside_dev * 100, 4),
        "sharpe_ratio": round(sharpe, 4) if sharpe is not None else None,
        "sortino_ratio": round(sortino, 4) if sortino is not None else None,
        "upside_capture_pct": round(upside_cap, 4) if upside_cap is not None else None,
        "downside_capture_pct": round(downside_cap, 4) if downside_cap is not None else None,
        "beta": round(fund_beta, 4) if fund_beta is not None else None,
        "jensen_alpha_pct": jensen_alpha_pct,
        **month_counts,
    }


def _pct(value: float | None) -> float | None:
    return round(value * 100, 4) if value is not None else None


def _distribution_to_pct(distribution: dict) -> dict:
    return {
        "count": distribution["count"],
        **{key: _pct(distribution[key]) for key in ("min", "p10", "p25", "median", "p75", "p90", "max")},
    }


def _consistency_to_pct(consistency: dict) -> dict:
    return {
        "aligned_windows": consistency["aligned_windows"],
        "beat_rate_pct": round(consistency["beat_rate_pct"], 4) if consistency["beat_rate_pct"] is not None else None,
        "avg_excess_return": _pct(consistency["avg_excess_return"]),
        "median_excess_return": _pct(consistency["median_excess_return"]),
        "worst_relative_return": _pct(consistency["worst_relative_return"]),
    }


def compute_rolling_returns(nav: pd.Series, benchmark: pd.Series | None, window_years: float) -> dict:
    """All returned figures are annualized rolling-CAGR percentages (not raw
    fractions), consistent with `compute_returns`'s `cagr_pct` fields."""
    roll = rolling_returns(nav, window_years)
    distribution = _distribution_to_pct(rolling_return_distribution(roll))

    consistency = None
    if benchmark is not None and not benchmark.empty and not roll.empty:
        bench_roll = rolling_returns(benchmark, window_years)
        consistency = _consistency_to_pct(benchmark_consistency(roll, bench_roll))

    return {
        "window_years": window_years,
        "available": not roll.empty,
        "reason": None if not roll.empty else "insufficient_history",
        "distribution": distribution,
        "benchmark_consistency": consistency,
    }


def compute_rolling_return_series(nav: pd.Series, window: str, lookback: str, today: date | None = None) -> dict:
    """A plottable time series for the rolling-return bar chart: one point
    per (downsampled) window, each carrying both the start and end date it
    actually spans (via `rolling_window_end_date` — `rolling_returns`
    itself only indexes each window by its start date) and the return
    earned over that span. Unlike `compute_rolling_returns`, this returns
    the actual series, not a distribution summary.

    `window` selects the rolling window length (1m/3m/6m/1y — sub-annual
    windows report a non-annualized simple return, see
    analytics/rolling_returns.py); `lookback` trims that series down to
    only the most recent 1/3/5/10 years' worth of start dates, so a fund
    with more history than the chosen lookback doesn't dump years of
    now-irrelevant bars into the chart.

    `today` is the calendar anchor every bar is sampled relative to — real
    wall-clock "today" by default (injectable for deterministic tests).
    Bars are generated by walking backward from today at the bar's own
    cadence and asof-matching each calendar target to this fund's nearest
    *actual* rolling-window start date on or before it (see
    `nearest_rolling_start_on_or_before`) — never by this fund's own last
    NAV date. This is what guarantees two funds viewed on the same day
    with the same window/lookback choice land on the same calendar dates
    wherever both have coverage: NAV history is backfilled/refreshed
    per-fund independently (see lazy_nav_backfill.py), so two funds can
    have a legitimately different "last NAV date" on any given day: with
    the old positional-from-each-fund's-own-last-date sampling, that alone
    was enough to shift every bar's date for one fund relative to the
    other.

    If a fund's data is stale enough, or has a real gap (see
    _MAX_PLAUSIBLE_WINDOW_SLIPPAGE_DAYS's own HDFC Flexi Cap precedent),
    that several consecutive calendar targets asof-match the same actual
    start date, that start date is only included once — producing fewer
    than the usual number of bars rather than fabricated/duplicate ones.

    `available: False` means there isn't enough NAV history for even one
    `window`-length rolling return yet — not that the lookback trimmed
    everything away (a fund with less history than the lookback still
    returns whatever points it has, covering its actual available span).
    """
    window_years = ROLLING_SERIES_WINDOWS_YEARS[window]
    lookback_years = ROLLING_SERIES_LOOKBACK_YEARS[lookback]

    roll = rolling_returns(nav, window_years)
    if roll.empty:
        return {
            "window": window,
            "lookback": lookback,
            "window_years": window_years,
            "annualized": window_years >= 1,
            "available": False,
            "reason": "insufficient_history",
            "points": [],
        }

    today_ts = pd.Timestamp(today or date.today())

    # The most recent a `window`-length rolling window COULD have started,
    # as of today — window_days before today, not today itself (a window
    # starting today would need NAV that doesn't exist yet). Every other
    # bar steps back from this anchor, so it's the shared calendar
    # reference point that makes two funds agree on bar dates.
    window_days = round(window_years * 365.25)
    anchor = today_ts - pd.Timedelta(days=window_days)

    # Same sizing as before: roughly one bar per `window` of calendar time
    # within the lookback, clamped to a readable range.
    target_points = max(MIN_ROLLING_SERIES_POINTS, min(MAX_ROLLING_SERIES_POINTS, round(lookback_years / window_years)))

    # Spread target_points bars evenly across the lookback span, counting
    # back from `anchor` — reduces to ~one `window`-length step apart in
    # the common (unclamped) case, and shrinks below window_years whenever
    # MIN/MAX clamping changed how many bars we're aiming for (e.g.
    # window="1y"/lookback="1y", the only pair where window_years equals
    # lookback_years: round(1/1)=1 gets clamped up to MIN=3, so each of
    # the 3 bars must be spaced ~4 months apart, not a full year apart, or
    # they'd all collapse onto the same single start date).
    cadence = pd.Timedelta(days=round(lookback_years * 365.25 / target_points))

    matched_starts: list[pd.Timestamp] = []
    seen: set[pd.Timestamp] = set()
    for k in range(target_points):
        target = anchor - k * cadence
        start = nearest_rolling_start_on_or_before(roll, target)
        if start is None:
            # This target, and every earlier one after it, predates this
            # fund's earliest available rolling-window start — nothing
            # further back to show.
            break
        if start not in seen:
            seen.add(start)
            matched_starts.append(start)
    matched_starts.reverse()  # oldest -> newest, chart reading order

    return {
        "window": window,
        "lookback": lookback,
        "window_years": window_years,
        "annualized": window_years >= 1,
        "available": True,
        "reason": None,
        "points": [
            {
                "start_date": _to_date(start),
                "end_date": _to_date(rolling_window_end_date(nav, start, window_years)),
                "return_pct": round(float(roll.loc[start]) * 100, 4),
            }
            for start in matched_starts
        ],
    }


def last_three_years(nav: pd.Series) -> pd.Series | None:
    """The part of `nav` covering its last three years, or None if it does
    not reach back that far (or has a hole where the period starts)."""
    if nav.empty:
        return None
    nav = nav.sort_index()
    start, _, _ = _resolve_return_window(nav, nav.index[-1], nav.index[0], 3, nav_history_backfilled=False)
    return None if start is None else nav.loc[start:]


def compute_fall_and_volatility(nav: pd.Series, risk_free_rate_annual: float) -> tuple[float | None, float | None]:
    """(biggest fall, volatility) of exactly the prices given, in per cent."""
    drawdown = compute_drawdown(nav)
    risk = compute_risk(nav, None, risk_free_rate_annual)
    return drawdown["max_drawdown_pct"], risk["volatility_pct"]


def compute_drawdown(nav: pd.Series) -> dict:
    if len(nav) < MIN_OBSERVATIONS_FOR_RISK:
        return {
            "available": False, "reason": "insufficient_history",
            "max_drawdown_pct": None, "peak_date": None, "peak_nav": None,
            "trough_date": None, "trough_nav": None, "recovered": None,
            "recovery_date": None, "recovery_duration_days": None,
        }
    result = max_drawdown(nav)
    return {
        "available": True,
        "reason": None,
        "max_drawdown_pct": round(result["max_drawdown_pct"] * 100, 4),
        "peak_date": _to_date(result["peak_date"]),
        "peak_nav": round(result["peak_nav"], 4),
        "trough_date": _to_date(result["trough_date"]),
        "trough_nav": round(result["trough_nav"], 4),
        "recovered": result["recovered"],
        "recovery_date": _to_date(result["recovery_date"]),
        "recovery_duration_days": result["recovery_duration_days"],
    }
