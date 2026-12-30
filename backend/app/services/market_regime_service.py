"""Bridges the per-regime analytics (analytics/market_regime.py) to the
Phase 10 API response — deterministic templated summaries only, built
directly from computed numbers (never an LLM call), per Rule 4.
"""
from __future__ import annotations

import pandas as pd

from analytics.market_regime import regime_metrics

# How far a series may start after, or stop before, a period and still count
# as covering it. Allows for weekends, holidays and prices published late.
MAX_EDGE_GAP = pd.Timedelta(days=14)


def _summary(fund: dict, benchmark: dict | None) -> str:
    if not fund["available"]:
        return "This fund has no prices for the whole of this period."

    fund_return = fund["return_pct"]
    if benchmark is None or not benchmark["available"]:
        return f"Returned {fund_return:+.1f}% during this period (no benchmark comparison available)."

    excess = fund_return - benchmark["return_pct"]
    if excess > 0.05:
        return (
            f"Outperformed its benchmark by {excess:.1f} percentage points during this period "
            f"({fund_return:+.1f}% vs {benchmark['return_pct']:+.1f}%)."
        )
    if excess < -0.05:
        return (
            f"Underperformed its benchmark by {abs(excess):.1f} percentage points during this period "
            f"({fund_return:+.1f}% vs {benchmark['return_pct']:+.1f}%)."
        )
    return f"Matched its benchmark during this period ({fund_return:+.1f}%)."


def _metrics_if_covered(series: pd.Series | None, start: pd.Timestamp, end: pd.Timestamp) -> dict | None:
    """Metrics for the period, or None if the series misses part of it: a
    fund launched halfway through a fall did not live through that fall."""
    if series is None:
        return None
    window = series.loc[start:end]
    if window.empty or window.index[0] - start > MAX_EDGE_GAP or end - window.index[-1] > MAX_EDGE_GAP:
        return None
    result = regime_metrics(series, start, end)
    return result if result["available"] else None


_UNAVAILABLE = {"available": False, "return_pct": None, "volatility_pct": None, "max_drawdown_pct": None}


def compute_regime_behavior(
    nav: pd.Series, benchmark: pd.Series | None, regimes: list
) -> dict:
    results = []
    outperform_count = 0
    comparable_count = 0

    for regime in regimes:
        start = pd.Timestamp(regime.start_date)
        end = pd.Timestamp(regime.end_date or getattr(regime, "data_until", None) or nav.index.max())
        if regime.end_date is None:
            # Compare up to the last day both have, if they are nearly level.
            for series in (nav, benchmark):
                if series is not None and not series.empty and pd.Timedelta(0) < end - series.index.max() <= MAX_EDGE_GAP:
                    end = series.index.max()
        fund_result = _metrics_if_covered(nav, start, end) or _UNAVAILABLE
        benchmark_result = _metrics_if_covered(benchmark, start, end)

        excess = None
        outperformed = None
        if fund_result["available"] and benchmark_result is not None and benchmark_result["available"]:
            excess = round(fund_result["return_pct"] - benchmark_result["return_pct"], 4)
            outperformed = excess > 0
            comparable_count += 1
            if outperformed:
                outperform_count += 1

        results.append({
            "regime_name": regime.name,
            "regime_type": regime.regime_type,
            "start_date": regime.start_date,
            "end_date": regime.end_date,
            "market_change_pct": getattr(regime, "change_pct", None),
            "fund_available": fund_result["available"],
            "fund_return_pct": round(fund_result["return_pct"], 4) if fund_result["available"] else None,
            "fund_volatility_pct": (
                round(fund_result["volatility_pct"], 4) if fund_result["volatility_pct"] is not None else None
            ),
            "fund_max_drawdown_pct": (
                round(fund_result["max_drawdown_pct"], 4) if fund_result["available"] else None
            ),
            "benchmark_available": benchmark_result["available"] if benchmark_result else False,
            "benchmark_return_pct": (
                round(benchmark_result["return_pct"], 4)
                if benchmark_result and benchmark_result["available"] else None
            ),
            "excess_return_pct": excess,
            "outperformed": outperformed,
            "summary": _summary(fund_result, benchmark_result),
        })

    return {
        "regimes": results,
        "regimes_with_comparison": comparable_count,
        "regimes_outperformed": outperform_count,
    }
