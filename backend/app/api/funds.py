"""Fund research API — Phase 5.

Structured, validated JSON only; SQLAlchemy models never returned directly
(Section 20). Analytics numbers are computed on demand from nav_history/
benchmark_history via app/services/fund_analytics_service.py, which wraps
the deterministic analytics/ engine — this endpoint layer contains no
financial arithmetic of its own.

/risk is the one exception: it first checks for a precomputed row set in
fund_metrics (data_pipeline/orchestration/precompute_metrics.py runs
nightly) and only falls back to a live computation on a cache miss. That
module's docstring explains why /returns and /drawdown still stay live —
their response shapes (per-window availability/dates; drawdown's own date
and boolean fields) don't fit fund_metrics' flat, numeric-only rows
without lossy encoding, whereas /risk's shape does, losslessly.
"""
from __future__ import annotations

from datetime import date as _date
from typing import Literal

import pandas as pd
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from analytics.alpha_beta import beta as compute_beta
from analytics.returns import cagr, returns_series
from app.core.config import get_settings
from app.core.database import get_db
from app.models.reference import Benchmark, Scheme, SchemeBenchmarkReturns, SchemeExpenseRatio, SchemeVariant
from app.repositories import fund_repository, portfolio_repository
from data_pipeline.orchestration.lazy_benchmark_backfill import ensure_benchmark_history
from data_pipeline.orchestration.lazy_nav_backfill import ensure_nav_history
from data_pipeline.orchestration.lazy_risk_free_rate import get_current_risk_free_rate
from data_pipeline.orchestration.precompute_metrics import RISK_COUNT_FIELDS, RISK_OPTIONAL_FIELDS, RISK_REQUIRED_FIELDS
from app.schemas.funds import (
    AmfiBenchmarkReturns,
    BenchmarkReturnPeriod,
    CategoryBenchmarkResponse,
    CategoryGroupsResponse,
    DiscoverFundsResponse,
    DiscoveryFiltersResponse,
    DrawdownResponse,
    FundDetail,
    FundFees,
    FundListItem,
    FundListResponse,
    FundScreenerResponse,
    FundSummary,
    IndexableFundsResponse,
    IntelligenceResponse,
    InvestmentValueResponse,
    NavHistoryResponse,
    PlanFees,
    ReturnsResponse,
    RiskResponse,
    RollingReturnSeriesResponse,
    RollingReturnsResponse,
    VariantSummary,
)
from app.core.categories import GROUP_ORDER, classify_category
from app.schemas.ai_explanation import AISummaryResponse
from app.schemas.fund_mix import MixFundResponse
from app.schemas.market_regime import MarketRegimeBehaviorResponse
from app.schemas.overlap import OverlapResponse
from app.schemas.portfolio import PortfolioResponse
from app.schemas.stress_test import StressTestResponse
from app.services import (
    ai_explanation_service,
    category_analytics_service,
    discovery_service,
    fund_analytics_service,
    fund_mix_service,
    fund_screener_service,
    market_pulse_service,
    market_regime_service,
    overlap_service,
    portfolio_intelligence_service,
    stress_test_service,
)

router = APIRouter(prefix="/api/funds", tags=["funds"])


def _variant_summary(db: Session, variant: SchemeVariant) -> VariantSummary:
    latest = fund_repository.get_latest_nav(db, variant.id)
    return VariantSummary(
        id=variant.id,
        plan=variant.plan,
        option=variant.option,
        amfi_code=variant.amfi_code,
        isin=variant.isin,
        latest_nav=float(latest.nav) if latest else None,
        latest_nav_date=latest.date if latest else None,
    )


def _fund_summary(scheme: Scheme) -> FundSummary:
    return FundSummary(
        id=scheme.id,
        scheme_name=scheme.name,
        category=scheme.category,
        amc_id=scheme.fund_family.amc.id,
        amc_name=scheme.fund_family.amc.name,
        fund_family_name=scheme.fund_family.name,
        benchmark_name=scheme.benchmark.name if scheme.benchmark else None,
    )


def _fund_list_items(db: Session, schemes: list[Scheme]) -> list[FundListItem]:
    ids = [s.id for s in schemes]
    growth = fund_repository.get_growth_3y(db, ids)
    fees = fund_repository.get_direct_fees(db, ids)

    def yearly_growth(scheme_id: int) -> float | None:
        if scheme_id not in growth:
            return None
        total_pct, start, end = growth[scheme_id]
        return cagr(100, 100 + total_pct, (end - start).days / 365.25) * 100

    return [
        FundListItem(
            **_fund_summary(s).model_dump(),
            growth_3y_pct=yearly_growth(s.id),
            fee_pct=total,
            own_fee_pct=own,
        )
        for s in schemes
        for total, own in [fees.get(s.id, (None, None))]
    ]


def _fund_detail(db: Session, scheme: Scheme) -> FundDetail:
    # The one the page's figures come from goes first.
    main = fund_repository.get_variant(db, scheme.id, "direct", "growth")
    shown = [v for v in scheme.variants if v.plan == "direct" and v.option == "growth"]
    shown.sort(key=lambda v: v.id != main.id)
    return FundDetail(
        **_fund_summary(scheme).model_dump(),
        variants=[_variant_summary(db, v) for v in shown],
        amfi_returns=_amfi_returns(db, scheme),
        fees=_fees(db, scheme),
        history_pending=main is None or bool(main.amfi_code and main.nav_history_backfilled_at is None),
    )


def _fees(db: Session, scheme: Scheme) -> FundFees | None:
    stored = db.get(SchemeExpenseRatio, scheme.id)
    if stored is None or stored.as_of_date < _date.today() - fund_repository.FEES_MAX_AGE:
        return None

    direct = PlanFees(**{part: getattr(stored, f"direct_{part}") for part in PlanFees.model_fields})
    return FundFees(as_of_date=stored.as_of_date, direct=direct)


def _amfi_returns(db: Session, scheme: Scheme) -> AmfiBenchmarkReturns | None:
    if not get_settings().show_amfi_benchmark_returns:
        return None
    stored = db.get(SchemeBenchmarkReturns, scheme.id)
    if stored is None:
        return None
    periods = [
        BenchmarkReturnPeriod(years=years, fund_pct=fund, benchmark_pct=benchmark)
        for years in (1, 3, 5, 10)
        if (fund := getattr(stored, f"fund_{years}y")) is not None
        and (benchmark := getattr(stored, f"benchmark_{years}y")) is not None
    ]
    if not periods:
        return None
    return AmfiBenchmarkReturns(as_of_date=stored.as_of_date, benchmark_name=stored.benchmark_name, periods=periods)


def _resolve_scheme(db: Session, fund_id: int) -> Scheme:
    scheme = fund_repository.get_scheme(db, fund_id)
    if scheme is None:
        raise HTTPException(status_code=404, detail=f"Fund {fund_id} not found")
    return scheme


def _resolve_variant(db: Session, scheme: Scheme) -> SchemeVariant:
    """The scheme's Direct Plan, Growth option variant, the only one this
    platform shows. Old `plan`/`option` query parameters are ignored."""
    variant = fund_repository.get_variant(db, scheme.id, "direct", "growth")
    if variant is None:
        raise HTTPException(status_code=404, detail=f"Fund {scheme.id} has no direct/growth variant")
    # First-view lazy backfill (Phase 15): fetches this variant's full NAV
    # history from mfapi.in the first time it's ever requested, then
    # persists it — every request after that is a no-op here. Never raises:
    # a failed attempt still lets the page render with whatever NAV history
    # already exists, and simply retries on the next view.
    ensure_nav_history(db, variant)
    return variant


def _benchmark_series(db: Session, scheme: Scheme, nav: pd.Series):
    """This fund's linked benchmark's price series, covering (at least)
    `nav`'s own date range — lazily backfilling any missing part of that
    range first (Section 6-9's "determine the research analysis period,
    then check/fetch/store" flow). Returns None when no benchmark is
    identified for this scheme at all; an identified-but-unfetchable
    benchmark still returns whatever's cached (possibly empty), which the
    analytics functions already treat as "not available" rather than a
    fabricated figure — same contract every other unavailable-data path in
    this file already uses.
    """
    benchmark_id = fund_repository.get_effective_benchmark_id(db, scheme)
    if benchmark_id is None:
        return None
    if not nav.empty:
        benchmark = db.get(Benchmark, benchmark_id)
        if benchmark is not None:
            start = nav.index.min().date()
            end = min(nav.index.max().date(), _date.today())
            ensure_benchmark_history(db, benchmark, start, end)
    return fund_repository.get_benchmark_series(db, benchmark_id)


def _risk_from_cache(db: Session, variant: SchemeVariant) -> dict | None:
    """Today's precomputed risk metrics for `variant`, reconstructed into
    the exact shape compute_risk returns — without touching raw
    nav_history at all. None on a cache miss (not yet precomputed today,
    or risk genuinely unavailable for this fund), in which case the
    caller falls back to a live computation exactly as before."""
    cached = fund_repository.get_cached_metrics(
        db, variant.id, RISK_REQUIRED_FIELDS + RISK_OPTIONAL_FIELDS, _date.today(), get_settings().analytics_version
    )
    if not all(field in cached for field in RISK_REQUIRED_FIELDS):
        return None
    return {
        "available": True,
        "reason": None,
        "observations_used": int(cached["observations_used"]),
        "risk_free_rate_pct": round(get_current_risk_free_rate(db) * 100, 4),
        "volatility_pct": cached["volatility_pct"],
        "downside_deviation_pct": cached["downside_deviation_pct"],
        "sharpe_ratio": cached.get("sharpe_ratio"),
        "sortino_ratio": cached.get("sortino_ratio"),
        "upside_capture_pct": cached.get("upside_capture_pct"),
        "downside_capture_pct": cached.get("downside_capture_pct"),
        "beta": cached.get("beta"),
        "jensen_alpha_pct": cached.get("jensen_alpha_pct"),
        **{field: int(cached[field]) if field in cached else None for field in RISK_COUNT_FIELDS},
    }


@router.get("", response_model=FundListResponse)
def list_funds(
    search: str | None = Query(
        None, description="Scheme name search — substring match, tolerant of minor typos"
    ),
    category: str | None = Query(None, description="Case-insensitive substring match, e.g. 'Large Cap'. Comma-separated terms OR together, e.g. 'Small Cap,Mid Cap'."),
    amc: str | None = Query(None, description="Case-insensitive substring match on AMC name"),
    group: str | None = Query(None, description="Category group from /api/funds/categories, e.g. \'Equity\'"),
    sub_category: str | None = Query(None, description="Category within the group, e.g. \'Large Cap\'"),
    min_growth: float | None = Query(None, description="Lowest growth a year over 3 years, in per cent"),
    max_fee: float | None = Query(None, description="Highest yearly fee, in per cent"),
    limit: int = Query(
        50, gt=0, le=2000,
        description="Max funds to return. The 2000 ceiling covers 'give me every fund' "
        "callers (a fund <select>, say) as well as paged browsing.",
    ),
    offset: int = Query(0, ge=0, description="Number of funds to skip, for paging"),
    sort: fund_repository.FundSort | None = Query(
        None, description="'name', 'growth' (3 years, highest first) or 'fee' (lowest first). Default: best match."
    ),
    db: Session = Depends(get_db),
) -> dict:
    # One extra row past `limit` (never returned to the caller) reveals
    # whether a next page exists, without a separate COUNT(*) query over
    # what's now a 1,800+ row table.
    schemes = fund_repository.list_schemes(
        db, search=search, category=category, amc_name=amc, limit=limit + 1, offset=offset,
        group=group, sub_category=sub_category, min_growth=min_growth, max_fee=max_fee, sort=sort,
    )
    has_more = len(schemes) > limit
    return {"items": _fund_list_items(db, schemes[:limit]), "has_more": has_more}


@router.get("/count")
def count_funds(
    search: str | None = Query(
        None, description="Scheme name search — substring match, tolerant of minor typos"
    ),
    category: str | None = Query(None, description="Case-insensitive substring match, e.g. 'Large Cap'. Comma-separated terms OR together, e.g. 'Small Cap,Mid Cap'."),
    amc: str | None = Query(None, description="Case-insensitive substring match on AMC name"),
    group: str | None = Query(None, description="Category group from /api/funds/categories, e.g. \'Equity\'"),
    sub_category: str | None = Query(None, description="Category within the group, e.g. \'Large Cap\'"),
    min_growth: float | None = Query(None, description="Lowest growth a year over 3 years, in per cent"),
    max_fee: float | None = Query(None, description="Highest yearly fee, in per cent"),
    db: Session = Depends(get_db),
) -> dict:
    """A lightweight total count — e.g. the dashboard's "Funds Covered"
    tile — without downloading every fund just to read len(list)."""
    return {
        "count": fund_repository.count_schemes(
            db, search=search, category=category, amc_name=amc, group=group, sub_category=sub_category,
            min_growth=min_growth, max_fee=max_fee,
        )
    }


@router.get("/categories", response_model=CategoryGroupsResponse)
def get_categories(db: Session = Depends(get_db)) -> dict:
    """Fund counts by category group and category, with AMFI's differing
    spellings of one category merged (app/core/categories.py)."""
    counts: dict[str, dict[str, int]] = {}
    for raw, count in fund_repository.list_categories(db):
        group, sub_category = classify_category(raw)
        subs = counts.setdefault(group, {})
        subs[sub_category] = subs.get(sub_category, 0) + count
    return {
        "groups": [
            {
                "group": group,
                "count": sum(counts[group].values()),
                "sub_categories": [{"name": name, "count": n} for name, n in sorted(counts[group].items())],
            }
            for group in GROUP_ORDER
            if group in counts
        ]
    }


@router.get("/discover/filters", response_model=DiscoveryFiltersResponse)
def get_discovery_filters() -> dict:
    """The catalog of named research filters (product-upgrade brief
    Section 8) — each with its exact, fixed definition, never a hidden
    threshold or a ranking."""
    return {"filters": discovery_service.list_filters()}


@router.get("/discover", response_model=DiscoverFundsResponse)
def get_discovered_funds(
    filter: str = Query(..., description="A filter key from GET /api/funds/discover/filters"),
    db: Session = Depends(get_db),
) -> dict:
    """Funds matching one named research filter, live-computed and capped
    for cost (see discovery_service.py) — an "Explore Research" module,
    not a ranking. 404s on an unrecognized filter key rather than
    silently returning an empty result."""
    result = discovery_service.discover_funds(db, filter)
    if result is None:
        raise HTTPException(status_code=404, detail=f"Unknown discovery filter: {filter}")
    return result


@router.get("/screener", response_model=FundScreenerResponse)
def get_fund_screener(
    sort_by: Literal["1m", "3m", "6m", "1y", "3y", "5y"] = Query("1y"),
    sort_dir: Literal["asc", "desc"] = Query("desc"),
    limit: int = Query(fund_screener_service.DEFAULT_LIMIT, ge=1, le=fund_screener_service.MAX_LIMIT),
    db: Session = Depends(get_db),
) -> dict:
    """A transparent, sortable table of real 1m/3m/6m/1y/3y/5y returns —
    served entirely from the daily-precomputed fund_period_returns table
    (data_pipeline/orchestration/period_return_rollup.py), never
    recalculated live. Not a ranking/"Top Performers" list (see
    FundScreenerResponse's docstring) — every number is shown with its
    own as-of/anchor date, sortable by the reader, not pre-judged."""
    return fund_screener_service.get_fund_screener(db, sort_by=sort_by, sort_dir=sort_dir, limit=limit)


@router.get("/indexable", response_model=IndexableFundsResponse)
def get_indexable_funds(db: Session = Depends(get_db)) -> dict:
    """Funds whose page has something to read (past prices or holdings), for
    the website's sitemap."""
    return {"fund_ids": fund_repository.list_indexable_scheme_ids(db)}


@router.get("/{fund_id}", response_model=FundDetail)
def get_fund(fund_id: int, db: Session = Depends(get_db)) -> FundDetail:
    scheme = _resolve_scheme(db, fund_id)
    return _fund_detail(db, scheme)


@router.get("/{fund_id}/returns", response_model=ReturnsResponse)
def get_fund_returns(
    fund_id: int,
    db: Session = Depends(get_db),
) -> dict:
    scheme = _resolve_scheme(db, fund_id)
    variant = _resolve_variant(db, scheme)
    nav = fund_repository.get_nav_series(db, variant.id)
    return fund_analytics_service.compute_returns(nav, variant.nav_history_backfilled_at is not None)


@router.get("/{fund_id}/investment-value", response_model=InvestmentValueResponse)
def get_fund_investment_value(
    fund_id: int,
    lumpsum: float | None = Query(None, gt=0, description="One-time lumpsum amount invested at each window's start"),
    sip_amount: float | None = Query(None, gt=0, description="Amount contributed each SIP installment"),
    sip_frequency: Literal["daily", "weekly", "monthly"] | None = Query(None, description="Required if sip_amount is given"),
    db: Session = Depends(get_db),
) -> dict:
    """Rupee-terms counterpart to /returns — what a lumpsum and/or SIP
    invested over each RETURN_WINDOWS_YEARS window would be worth today.
    See compute_investment_value."""
    if lumpsum is None and sip_amount is None:
        raise HTTPException(status_code=422, detail="Provide at least one of lumpsum or sip_amount")
    if sip_amount is not None and sip_frequency is None:
        raise HTTPException(status_code=422, detail="sip_frequency is required when sip_amount is given")

    scheme = _resolve_scheme(db, fund_id)
    variant = _resolve_variant(db, scheme)
    nav = fund_repository.get_nav_series(db, variant.id)
    return fund_analytics_service.compute_investment_value(
        nav, lumpsum, sip_amount, sip_frequency, variant.nav_history_backfilled_at is not None
    )


@router.get("/{fund_id}/nav-history", response_model=NavHistoryResponse)
def get_fund_nav_history(
    fund_id: int,
    db: Session = Depends(get_db),
) -> dict:
    scheme = _resolve_scheme(db, fund_id)
    variant = _resolve_variant(db, scheme)
    nav = fund_repository.get_nav_series(db, variant.id)
    benchmark = _benchmark_series(db, scheme, nav)
    if benchmark is not None:
        benchmark = fund_repository.within_nav_dates(benchmark, nav)
    return {
        "variant": _variant_summary(db, variant),
        "benchmark_name": scheme.benchmark.name if scheme.benchmark else None,
        "fund_points": fund_analytics_service.series_to_points(nav),
        "benchmark_points": fund_analytics_service.series_to_points(benchmark) if benchmark is not None else [],
    }


@router.get("/{fund_id}/mix-data", response_model=MixFundResponse)
def get_fund_mix_data(fund_id: int, db: Session = Depends(get_db)) -> dict:
    """Month-start prices, fee and holdings, for testing a mix of funds. Only
    reads what is stored: `history_pending` tells the page to load the past
    prices first (see the website's /load-history)."""
    scheme = _resolve_scheme(db, fund_id)
    variant = fund_repository.get_variant(db, scheme.id, "direct", "growth")
    if variant is None:
        raise HTTPException(status_code=404, detail=f"Fund {fund_id} has no direct/growth variant")
    return fund_mix_service.mix_fund(db, scheme, variant)


@router.get("/{fund_id}/risk", response_model=RiskResponse)
def get_fund_risk(
    fund_id: int,
    db: Session = Depends(get_db),
) -> dict:
    scheme = _resolve_scheme(db, fund_id)
    variant = _resolve_variant(db, scheme)

    cached = _risk_from_cache(db, variant)
    if cached is not None:
        return cached

    nav = fund_repository.get_nav_series(db, variant.id)
    benchmark = _benchmark_series(db, scheme, nav)
    risk_free_rate = get_current_risk_free_rate(db)
    return fund_analytics_service.compute_risk(nav, benchmark, risk_free_rate)


@router.get("/{fund_id}/rolling-returns", response_model=RollingReturnsResponse)
def get_fund_rolling_returns(
    fund_id: int,
    window_years: float = Query(3.0, gt=0, le=10, description="Rolling window length in years, e.g. 1, 3, 5"),
    db: Session = Depends(get_db),
) -> dict:
    scheme = _resolve_scheme(db, fund_id)
    variant = _resolve_variant(db, scheme)
    nav = fund_repository.get_nav_series(db, variant.id)
    benchmark = _benchmark_series(db, scheme, nav)
    return fund_analytics_service.compute_rolling_returns(nav, benchmark, window_years)


@router.get("/{fund_id}/rolling-returns-series", response_model=RollingReturnSeriesResponse)
def get_fund_rolling_returns_series(
    fund_id: int,
    window: Literal["1m", "3m", "6m", "1y"] = Query("3m", description="Rolling window length"),
    lookback: Literal["1y", "3y", "5y", "10y"] = Query("1y", description="How far back the chart goes"),
    db: Session = Depends(get_db),
) -> dict:
    """Plottable rolling-return series for the bar chart — see
    RollingReturnSeriesResponse and compute_rolling_return_series. Distinct
    from /rolling-returns, which reports a distribution summary rather than
    a time series."""
    scheme = _resolve_scheme(db, fund_id)
    variant = _resolve_variant(db, scheme)
    nav = fund_repository.get_nav_series(db, variant.id)
    return fund_analytics_service.compute_rolling_return_series(nav, window, lookback)


@router.get("/{fund_id}/drawdown", response_model=DrawdownResponse)
def get_fund_drawdown(
    fund_id: int,
    db: Session = Depends(get_db),
) -> dict:
    scheme = _resolve_scheme(db, fund_id)
    variant = _resolve_variant(db, scheme)
    nav = fund_repository.get_nav_series(db, variant.id)
    return fund_analytics_service.compute_drawdown(nav)


@router.get("/{fund_id}/category-benchmark", response_model=CategoryBenchmarkResponse)
def get_fund_category_benchmark(fund_id: int, db: Session = Depends(get_db)) -> dict:
    """Fund vs. category-average vs. own-benchmark CAGR/drawdown/volatility
    — the "Fund → Category → Benchmark" context layer (product-upgrade
    brief Section 5). Category figures are averages of what the daily job
    stored for same-category funds over the same three years, left out when
    too few qualify (see category_analytics_service.py); never triggers a
    NAV backfill for category peers. Benchmark figures come from this fund's own linked index."""
    scheme = _resolve_scheme(db, fund_id)
    # The fund page asks for this before anything else, so this fund's own
    # NAV history has to be loaded here too: it decides which index dates
    # get fetched and compared.
    variant = fund_repository.get_default_variant(db, scheme.id)
    if variant is not None:
        ensure_nav_history(db, variant)
    return category_analytics_service.compute_fund_context(
        db, scheme, risk_free_rate_annual=get_current_risk_free_rate(db)
    )


@router.get("/{fund_id}/market-regimes", response_model=MarketRegimeBehaviorResponse)
def get_fund_market_regimes(
    fund_id: int,
    db: Session = Depends(get_db),
) -> dict:
    """How the fund did in each past rise and fall of the market."""
    scheme = _resolve_scheme(db, fund_id)
    variant = _resolve_variant(db, scheme)
    nav = fund_repository.get_nav_series(db, variant.id)
    benchmark = _benchmark_series(db, scheme, nav)
    regimes, note = market_pulse_service.market_periods(db)
    return {
        **market_regime_service.compute_regime_behavior(nav, benchmark, regimes),
        "methodology_note": note,
    }


@router.get("/{fund_id}/stress-test", response_model=StressTestResponse)
def get_fund_stress_test(
    fund_id: int,
    db: Session = Depends(get_db),
) -> dict:
    """Hypothetical stress scenarios (Phase 11) — see
    StressTestResponse.hypothetical_notice. Index-shock scenarios use beta
    against this fund's own benchmark; sector/market-cap scenarios use
    Phase 7's disclosed holdings exposure. Scenarios needing data this
    platform doesn't have (rates, recession, currency, inflation) are
    explicitly marked unavailable rather than estimated with invented
    sensitivities."""
    scheme = _resolve_scheme(db, fund_id)
    variant = _resolve_variant(db, scheme)
    nav = fund_repository.get_nav_series(db, variant.id)
    benchmark = _benchmark_series(db, scheme, nav)

    fund_beta = None
    if benchmark is not None and not benchmark.empty:
        fund_returns = returns_series(nav)
        benchmark_returns = returns_series(benchmark)
        try:
            fund_beta = compute_beta(fund_returns, benchmark_returns)
        except ValueError:
            fund_beta = None

    holdings, _ = _get_latest_holdings(db, scheme.id)
    sector_allocation = None
    market_cap_allocation = None
    if holdings:
        dna = portfolio_intelligence_service.compute_portfolio_dna(holdings)
        sector_allocation = {s["label"]: s["weight_pct"] for s in dna["sector_allocation"]}
        market_cap_allocation = {s["label"]: s["weight_pct"] for s in dna["market_cap_allocation"]}

    scenarios = stress_test_service.run_stress_test(
        fund_beta, sector_allocation, market_cap_allocation, hedged=stress_test_service.is_hedged(scheme.category)
    )
    return {
        "fund_beta": round(fund_beta, 4) if fund_beta is not None else None,
        "scenarios": scenarios,
    }


@router.get("/{fund_id}/ai-summary", response_model=AISummaryResponse)
def get_fund_ai_summary(
    fund_id: int,
    db: Session = Depends(get_db),
) -> dict:
    """AI Explanation Layer (Phase 12). The AI computes nothing — it only
    ever sees the `facts_used` dict below (built entirely from the other
    already-computed, already-tested endpoints on this router) and every
    number in its output is verified against those same facts before
    being returned. See ai_explanation_service.py's module docstring."""
    scheme = _resolve_scheme(db, fund_id)
    variant = _resolve_variant(db, scheme)
    nav = fund_repository.get_nav_series(db, variant.id)
    benchmark = _benchmark_series(db, scheme, nav)
    risk_free_rate = get_current_risk_free_rate(db)

    returns = fund_analytics_service.compute_returns(nav, variant.nav_history_backfilled_at is not None)
    risk = fund_analytics_service.compute_risk(nav, benchmark, risk_free_rate)
    drawdown = fund_analytics_service.compute_drawdown(nav)
    rolling = fund_analytics_service.compute_rolling_returns(nav, benchmark, 3.0)

    regimes, _ = market_pulse_service.market_periods(db)
    regime_behavior = market_regime_service.compute_regime_behavior(nav, benchmark, regimes) if regimes else None

    holdings, _ = _get_latest_holdings(db, scheme.id)
    portfolio_dna = portfolio_intelligence_service.compute_portfolio_dna(holdings) if holdings else None

    facts = ai_explanation_service.build_fund_facts(
        fund_name=scheme.name,
        category=scheme.category,
        amc_name=scheme.fund_family.amc.name,
        benchmark_name=scheme.benchmark.name if scheme.benchmark else None,
        returns=returns,
        risk=risk,
        drawdown=drawdown,
        rolling=rolling,
        regime_behavior=regime_behavior,
        portfolio_dna=portfolio_dna,
    )
    db.commit()  # hand the connection back before the slow AI call
    return ai_explanation_service.generate_fund_summary(facts)


@router.get("/{fund_id}/portfolio", response_model=PortfolioResponse)
def get_fund_portfolio(fund_id: int, db: Session = Depends(get_db)) -> dict:
    """Portfolio DNA + concentration (Phase 7). Scheme-level, not
    variant-specific — holdings are identical across a scheme's plan/
    option variants."""
    scheme = _resolve_scheme(db, fund_id)
    holdings, snapshot = _get_latest_holdings(db, scheme.id)
    if snapshot is None:
        result = portfolio_intelligence_service.compute_portfolio_dna([])
        result["as_of_date"] = None
        result["source_name"] = None
        return result

    source = portfolio_repository.get_snapshot_source(db, snapshot)
    result = portfolio_intelligence_service.compute_portfolio_dna(holdings)
    result["as_of_date"] = snapshot.as_of_date
    result["source_name"] = source.name if source else None
    return result


def _get_latest_holdings(db: Session, scheme_id: int):
    snapshot = portfolio_repository.get_latest_snapshot(db, scheme_id)
    if snapshot is None:
        return [], None
    return portfolio_repository.get_holdings(db, snapshot.id), snapshot


@router.get("/{fund_id}/overlap", response_model=OverlapResponse)
def get_fund_overlap(fund_id: int, compare_to: int = Query(..., description="Fund id to compare against"),
                      db: Session = Depends(get_db)) -> dict:
    """Pairwise fund overlap (Phase 8). Scheme-level, like /portfolio.
    Return correlation uses each scheme's direct/growth NAV series (or the
    first available variant) — see fund_repository.get_default_variant."""
    if fund_id == compare_to:
        raise HTTPException(status_code=400, detail="Cannot compare a fund to itself")

    scheme_a = _resolve_scheme(db, fund_id)
    scheme_b = _resolve_scheme(db, compare_to)

    holdings_a, snapshot_a = _get_latest_holdings(db, scheme_a.id)
    holdings_b, snapshot_b = _get_latest_holdings(db, scheme_b.id)

    variant_a = fund_repository.get_default_variant(db, scheme_a.id)
    variant_b = fund_repository.get_default_variant(db, scheme_b.id)
    for variant in (variant_a, variant_b):
        if variant:
            ensure_nav_history(db, variant)
    returns_a = returns_series(fund_repository.get_nav_series(db, variant_a.id)) if variant_a else None
    returns_b = returns_series(fund_repository.get_nav_series(db, variant_b.id)) if variant_b else None

    result = overlap_service.compute_overlap(holdings_a, holdings_b, returns_a, returns_b)
    result["fund_a"] = {"id": scheme_a.id, "scheme_name": scheme_a.name}
    result["fund_b"] = {"id": scheme_b.id, "scheme_name": scheme_b.name}
    result["as_of_date_a"] = snapshot_a.as_of_date if snapshot_a else None
    result["as_of_date_b"] = snapshot_b.as_of_date if snapshot_b else None
    return result


@router.get("/{fund_id}/intelligence", response_model=IntelligenceResponse)
def get_fund_intelligence(
    fund_id: int,
    db: Session = Depends(get_db),
) -> dict:
    scheme = _resolve_scheme(db, fund_id)
    variant = _resolve_variant(db, scheme)
    nav = fund_repository.get_nav_series(db, variant.id)
    benchmark = _benchmark_series(db, scheme, nav)
    risk_free_rate = get_current_risk_free_rate(db)

    return {
        "fund": _fund_detail(db, scheme),
        "variant": _variant_summary(db, variant),
        "returns": fund_analytics_service.compute_returns(nav, variant.nav_history_backfilled_at is not None),
        "risk": fund_analytics_service.compute_risk(nav, benchmark, risk_free_rate),
        "rolling_3y": fund_analytics_service.compute_rolling_returns(nav, benchmark, 3.0),
        "drawdown": fund_analytics_service.compute_drawdown(nav),
    }
