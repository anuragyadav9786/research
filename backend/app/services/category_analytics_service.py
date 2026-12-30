"""Fund -> Category -> Benchmark context — the product-upgrade brief's
Section 5.

Everything here covers the same three years, because a longer history has
seen more falls: set against peers with three months of prices, a fund
with thirteen years behind it would look far riskier than it is. A fund
younger than three years is compared with its benchmark since its own
first price, and with no category average.

Category averages come from figures the daily jobs store, never from the
peers' price histories (reading those took many seconds a page):
- growth from fund_period_returns, which covers most equity funds;
- biggest fall and volatility from fund_metrics, which has them only for
  funds with three years of saved prices, i.e. those people have opened.
  Loading every fund's prices would not fit the free database.
An average of fewer than MIN_FUNDS_FOR_AVERAGE funds is left out, and the
number of funds behind each one is returned so the page can state it.

Benchmark figures are a separate, cheaper computation: the fund's own
linked index (Scheme.benchmark, a raw price series in benchmark_history)
run through the exact same compute_returns/compute_drawdown/compute_risk
functions — the fund's actual named benchmark, not a stand-in index fund
like the homepage's BenchmarkDeltaBadge uses (that trick exists there only
because a *cross-fund* homepage comparison needs one fixed benchmark to
compare every featured fund against; here we already have this specific
fund's own correct benchmark series on hand).
"""
from __future__ import annotations

from datetime import date

import pandas as pd
from sqlalchemy.orm import Session

from app.core.categories import OTHER, classify_category
from app.models.reference import Benchmark, Scheme
from app.repositories import fund_repository
from app.services import fund_analytics_service
from data_pipeline.orchestration.lazy_benchmark_backfill import ensure_benchmark_history
from data_pipeline.orchestration.precompute_metrics import MAX_DRAWDOWN_3Y, VOLATILITY_3Y

# A sample of up to this many funds is plenty to be a representative
# average, not a research-grade census.
MAX_CATEGORY_SAMPLE = 100
# Below this, one unusual fund decides the "average".
MIN_FUNDS_FOR_AVERAGE = 5
# How late a benchmark's history may start and still cover the period.
_MAX_LATE_START = pd.Timedelta(days=20)


def _average(values: list[float]) -> float | None:
    if len(values) < MIN_FUNDS_FOR_AVERAGE:
        return None
    return round(sum(values) / len(values), 4)


def _category_averages(db: Session, category: str, exclude_scheme_id: int) -> dict:
    # Peers across every spelling AMFI uses for this category. "Other" is a
    # catch-all, so it only compares identical raw strings.
    group, sub_category = classify_category(category)
    if group == OTHER or sub_category == "Other":
        schemes = fund_repository.list_schemes(db, category=category, limit=MAX_CATEGORY_SAMPLE)
    else:
        schemes = fund_repository.list_schemes(db, group=group, sub_category=sub_category, limit=MAX_CATEGORY_SAMPLE)
    peer_ids = [s.id for s in schemes if s.id != exclude_scheme_id]

    growth = [
        ((1 + total_pct / 100) ** (365.25 / (end - start).days) - 1) * 100
        for total_pct, start, end in fund_repository.get_growth_3y(db, peer_ids).values()
    ]
    stored = fund_repository.get_latest_stored_metrics(
        db, fund_repository.get_default_variant_ids(db, peer_ids), (MAX_DRAWDOWN_3Y, VOLATILITY_3Y)
    ).values()
    falls = [figures[MAX_DRAWDOWN_3Y] for figures in stored if MAX_DRAWDOWN_3Y in figures]
    volatilities = [figures[VOLATILITY_3Y] for figures in stored if VOLATILITY_3Y in figures]

    averages = {
        "avg_cagr_3y_pct": _average(growth),
        "avg_max_drawdown_pct": _average(falls),
        "avg_volatility_pct": _average(volatilities),
    }
    available = any(value is not None for value in averages.values())
    return {
        "available": available,
        "reason": None if available else "too_few_funds" if growth or falls else "no_comparable_funds",
        "category": category,
        "growth_funds_included": len(growth),
        "risk_funds_included": len(falls),
        **averages,
    }


_EMPTY_BENCHMARK_FIGURES = {
    "benchmark_name": None,
    "benchmark_cagr_3y_pct": None,
    "benchmark_max_drawdown_pct": None,
    "benchmark_volatility_pct": None,
}


def _benchmark_figures(
    db: Session,
    scheme: Scheme,
    fund_nav: pd.Series,
    risk_free_rate_annual: float,
    period_start: pd.Timestamp | None = None,
) -> dict:
    """Fund's own benchmark, run through the exact same
    compute_returns/compute_drawdown/compute_risk functions used for the
    fund and category figures — see this module's docstring. Lazily
    ensures (Section 6) the benchmark's price history covers `fund_nav`'s
    own date range before reading it, same as the fund detail page's other
    benchmark-consuming endpoints (app/api/funds.py's _benchmark_series).

    `benchmark_reason` covers only the two conditions that apply
    uniformly to every metric here — "no_benchmark_mapped" (scheme has no
    known benchmark at all) and "data_unavailable" (benchmark identified,
    but its price history is completely empty) — never
    "insufficient_history", because that's a PER-METRIC condition: with a
    non-empty series, it's entirely possible for e.g. the 3-year CAGR
    window to come up short while drawdown/volatility (which need far
    fewer observations — see MIN_OBSERVATIONS_FOR_RISK) succeed, so no
    single reason can correctly describe all three at once. When the
    series is non-empty, `benchmark_reason` is left None even if some
    individual figures are still null; the frontend
    (CategoryBenchmarkRow) defaults an unreasoned null value to
    "insufficient_history" per metric, which is correct precisely because
    it means "we have some benchmark data, just not enough for this
    window" — never a flat null the UI can't explain.
    """
    benchmark_id = fund_repository.get_effective_benchmark_id(db, scheme)
    if benchmark_id is None:
        return {**_EMPTY_BENCHMARK_FIGURES, "benchmark_reason": "no_benchmark_mapped"}

    benchmark = db.get(Benchmark, benchmark_id)
    benchmark_name = benchmark.name if benchmark else None

    if benchmark is not None and not fund_nav.empty:
        start = fund_nav.index.min().date()
        end = min(fund_nav.index.max().date(), date.today())
        ensure_benchmark_history(db, benchmark, start, end)

    benchmark_series = fund_repository.within_nav_dates(
        fund_repository.get_benchmark_series(db, benchmark_id), fund_nav
    )
    if benchmark_series.empty:
        return {**_EMPTY_BENCHMARK_FIGURES, "benchmark_name": benchmark_name, "benchmark_reason": "data_unavailable"}

    returns = fund_analytics_service.compute_returns(benchmark_series)
    window_3y = returns["windows"].get("3y")
    cagr_3y = window_3y["cagr_pct"] if window_3y and window_3y["available"] else None

    # Biggest fall and volatility over the fund's own comparison period. An
    # index whose history starts well into it would look calmer than it was.
    in_period = benchmark_series if period_start is None else benchmark_series.loc[period_start:]
    max_drawdown = volatility = None
    if not in_period.empty and (period_start is None or in_period.index[0] - period_start <= _MAX_LATE_START):
        max_drawdown, volatility = fund_analytics_service.compute_fall_and_volatility(in_period, risk_free_rate_annual)

    return {
        "benchmark_name": benchmark_name,
        "benchmark_cagr_3y_pct": cagr_3y,
        "benchmark_max_drawdown_pct": max_drawdown,
        "benchmark_volatility_pct": volatility,
        # None here doesn't mean "no reason" — it means "no reason that
        # applies to every metric uniformly"; a null figure alongside a
        # None reason is exactly the per-metric insufficient-history case
        # the frontend fills in (see this function's docstring).
        "benchmark_reason": None,
    }


def compute_fund_context(db: Session, scheme: Scheme, risk_free_rate_annual: float) -> dict:
    variant = fund_repository.get_default_variant(db, scheme.id)
    fund_nav = fund_repository.get_nav_series(db, variant.id) if variant is not None else pd.Series(dtype=float)

    recent = fund_analytics_service.last_three_years(fund_nav)
    compared = fund_nav if recent is None else recent
    fall, volatility = fund_analytics_service.compute_fall_and_volatility(compared, risk_free_rate_annual)

    category = _category_averages(db, scheme.category, exclude_scheme_id=scheme.id)
    if recent is None:
        category |= {"avg_max_drawdown_pct": None, "avg_volatility_pct": None}
    period_start = None if compared.empty else compared.index[0]
    return {
        **category,
        "fund_max_drawdown_pct": fall,
        "fund_volatility_pct": volatility,
        "covers_three_years": recent is not None,
        **_benchmark_figures(db, scheme, fund_nav, risk_free_rate_annual, period_start),
    }
