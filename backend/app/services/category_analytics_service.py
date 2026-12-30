"""Fund -> Category -> Benchmark context — the product-upgrade brief's
Section 5.

Category averages come from fund_metrics, which the daily job fills with
each fund's own 3-year growth, biggest fall and volatility (see
precompute_metrics.py). They used to be worked out from every peer's full
price history on each request, which took many seconds on the live
server. Only a peer the job has not covered yet is still worked out live.

The stored figures are at most a day behind. A fund whose older prices
were fetched today joins the 3-year average after the next daily run.

Never triggers lazy_nav_backfill.ensure_nav_history for a peer: a category
can hold dozens of funds, and that would turn "show me a category average"
into a slow external-API fan-out. A fund with no NAV history yet is simply
skipped from the average — same "not enough data" honesty this platform
already applies everywhere else, never a fabricated stand-in value.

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

# A sample of up to this many funds is plenty to be a representative
# average, not a research-grade census. It also bounds the live work when
# the daily job has not stored any figures yet.
MAX_CATEGORY_SAMPLE = 100


CAGR_3Y, MAX_DRAWDOWN, VOLATILITY = "cagr_3y", "max_drawdown_pct", "volatility_pct"


def _live_figures(db: Session, variant_id: int, risk_free_rate_annual: float) -> dict[str, float]:
    """What the daily job would store for this fund, for one it has not
    covered yet. Empty if the fund has no prices."""
    nav = fund_repository.get_nav_series(db, variant_id)
    if nav.empty:
        return {}
    figures: dict[str, float] = {}
    window_3y = fund_analytics_service.compute_returns(nav)["windows"]["3y"]
    if window_3y["available"]:
        figures[CAGR_3Y] = window_3y["cagr_pct"]
    drawdown = fund_analytics_service.compute_drawdown(nav)
    if drawdown["available"]:
        figures[MAX_DRAWDOWN] = drawdown["max_drawdown_pct"]
    risk = fund_analytics_service.compute_risk(nav, None, risk_free_rate_annual)
    if risk["available"]:
        figures[VOLATILITY] = risk["volatility_pct"]
    return figures


def _category_averages(db: Session, category: str, exclude_scheme_id: int, risk_free_rate_annual: float) -> dict:
    # Peers across every spelling AMFI uses for this category. "Other" is a
    # catch-all, so it only compares identical raw strings.
    group, sub_category = classify_category(category)
    if group == OTHER or sub_category == "Other":
        schemes = fund_repository.list_schemes(db, category=category, limit=MAX_CATEGORY_SAMPLE)
    else:
        schemes = fund_repository.list_schemes(db, group=group, sub_category=sub_category, limit=MAX_CATEGORY_SAMPLE)

    variant_ids = fund_repository.get_default_variant_ids(db, [s.id for s in schemes if s.id != exclude_scheme_id])
    stored = fund_repository.get_latest_stored_metrics(db, variant_ids, (CAGR_3Y, MAX_DRAWDOWN, VOLATILITY))
    peers = [stored.get(v) or _live_figures(db, v, risk_free_rate_annual) for v in variant_ids]
    peers = [figures for figures in peers if figures]

    if not peers:
        return {
            "available": False,
            "reason": "no_comparable_funds",
            "category": category,
            "funds_included": 0,
            "avg_cagr_3y_pct": None,
            "avg_max_drawdown_pct": None,
            "avg_volatility_pct": None,
        }

    def _avg(name: str) -> float | None:
        values = [figures[name] for figures in peers if name in figures]
        return round(sum(values) / len(values), 4) if values else None

    return {
        "available": True,
        "reason": None,
        "category": category,
        "funds_included": len(peers),
        "avg_cagr_3y_pct": _avg(CAGR_3Y),
        "avg_max_drawdown_pct": _avg(MAX_DRAWDOWN),
        "avg_volatility_pct": _avg(VOLATILITY),
    }


_EMPTY_BENCHMARK_FIGURES = {
    "benchmark_name": None,
    "benchmark_cagr_3y_pct": None,
    "benchmark_max_drawdown_pct": None,
    "benchmark_volatility_pct": None,
}


def _benchmark_figures(db: Session, scheme: Scheme, fund_nav: pd.Series, risk_free_rate_annual: float) -> dict:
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
    drawdown = fund_analytics_service.compute_drawdown(benchmark_series)
    risk = fund_analytics_service.compute_risk(benchmark_series, None, risk_free_rate_annual)

    cagr_3y = window_3y["cagr_pct"] if window_3y and window_3y["available"] else None
    max_drawdown = drawdown["max_drawdown_pct"] if drawdown["available"] else None
    volatility = risk["volatility_pct"] if risk["available"] else None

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
    category = _category_averages(db, scheme.category, exclude_scheme_id=scheme.id, risk_free_rate_annual=risk_free_rate_annual)
    variant = fund_repository.get_default_variant(db, scheme.id)
    fund_nav = fund_repository.get_nav_series(db, variant.id) if variant is not None else pd.Series(dtype=float)
    benchmark = _benchmark_figures(db, scheme, fund_nav, risk_free_rate_annual)
    return {**category, **benchmark}
