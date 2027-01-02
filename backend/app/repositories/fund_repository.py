"""Read-only data access for fund research endpoints.

Kept deliberately thin: query construction and ORM-to-pandas conversion
only, no business logic and no response shaping (that's
app/services/fund_analytics_service.py and app/schemas/funds.py) — so the
same queries can be reused by a future non-API caller (e.g. a batch
analytics job) without dragging API concerns along.
"""
from __future__ import annotations

from datetime import date, timedelta
from typing import Literal

import pandas as pd
from sqlalchemy import Numeric, and_, cast, exists, func, or_, select
from sqlalchemy.orm import Session, joinedload

from analytics.unit_splits import in_todays_units
from app.core.categories import classify_category
from app.models.reference import (
    AMC,
    Benchmark,
    FundBenchmarkHistory,
    FundFamily,
    Scheme,
    SchemeExpenseRatio,
    SchemeVariant,
)
from app.models.timeseries import BenchmarkHistory, FundMetric, FundPeriodReturn, NavHistory, PortfolioSnapshot

# How tolerant fuzzy fund-name search is to typos: word_similarity() (from
# the pg_trgm extension — see database/migrations/versions/*_phase_16_*)
# finds the best-matching substring of Scheme.name for the search term and
# scores it 0-1. Below ~0.3 a "match" is usually two unrelated names that
# happen to share a few trigrams, so results stop feeling like typo
# tolerance and start feeling random.
FUZZY_SEARCH_THRESHOLD = 0.3

# AMFI's fee file is daily, so an older fee means the fund stopped being reported.
FEES_MAX_AGE = timedelta(days=60)
# Growth is worked out daily too. Long holidays leave gaps of a few days.
GROWTH_MAX_AGE = timedelta(days=14)

FundSort = Literal["name", "growth", "fee"]


# A scheme without a Direct Growth variant is not part of the catalogue.
HAS_DIRECT_GROWTH = Scheme.variants.any(and_(SchemeVariant.plan == "direct", SchemeVariant.option == "growth"))


def get_scheme_names(db: Session, amc_id: int) -> dict[int, str]:
    """{scheme id: name} for one fund house's schemes in the catalogue."""
    rows = (
        db.query(Scheme.id, Scheme.name)
        .join(FundFamily, Scheme.fund_family_id == FundFamily.id)
        .filter(FundFamily.amc_id == amc_id, HAS_DIRECT_GROWTH)
        .order_by(Scheme.name, Scheme.id)
    )
    return {scheme_id: name for scheme_id, name in rows}


def list_categories(db: Session) -> list[tuple[str, int]]:
    """(raw category, scheme count) for every scheme in the catalogue."""
    rows = db.query(Scheme.category, func.count(Scheme.id)).filter(HAS_DIRECT_GROWTH).group_by(Scheme.category).all()
    return [(category, count) for category, count in rows]


def list_indexable_scheme_ids(db: Session) -> list[int]:
    """Schemes in the catalogue with loaded past prices or saved holdings."""
    has_history = Scheme.variants.any(
        and_(
            SchemeVariant.plan == "direct",
            SchemeVariant.option == "growth",
            SchemeVariant.nav_history_backfilled_at.is_not(None),
        )
    )
    has_holdings = exists().where(PortfolioSnapshot.scheme_id == Scheme.id)
    rows = db.query(Scheme.id).filter(HAS_DIRECT_GROWTH, or_(has_history, has_holdings)).order_by(Scheme.id)
    return [scheme_id for (scheme_id,) in rows]


def _raw_categories(db: Session, group: str, sub_category: str | None) -> list[str]:
    matches = []
    for raw, _ in list_categories(db):
        raw_group, raw_sub = classify_category(raw)
        if raw_group == group and (sub_category is None or raw_sub == sub_category):
            matches.append(raw)
    return matches


def _category_filter(category: str):
    # Comma-separated categories OR together (e.g. "Small Cap,Mid Cap" for
    # an "aggressive growth" persona spanning both) — each term still an
    # independent substring match against the free-text AMFI category
    # string, same as a single category always has been.
    terms = [t.strip() for t in category.split(",") if t.strip()]
    if len(terms) <= 1:
        return Scheme.category.ilike(f"%{terms[0] if terms else category}%")
    return or_(*(Scheme.category.ilike(f"%{t}%") for t in terms))


def _name_search_filter(search: str):
    # ILIKE first: a plain substring match should never depend on the
    # trigram extension being present/healthy. word_similarity() is the
    # fallback that catches what ILIKE can't — a search term that's a
    # near-miss (typo, transposed letters, a dropped word) rather than an
    # exact substring of the fund name.
    return or_(Scheme.name.ilike(f"%{search}%"), func.word_similarity(search, Scheme.name) > FUZZY_SEARCH_THRESHOLD)


def _recent_growth_3y(db: Session):
    """scheme_id, return_pct, anchor_date, as_of_date per scheme's Direct Growth plan."""
    return (
        db.query(
            SchemeVariant.scheme_id,
            FundPeriodReturn.return_pct,
            FundPeriodReturn.anchor_date,
            FundPeriodReturn.as_of_date,
        )
        .join(FundPeriodReturn, FundPeriodReturn.scheme_variant_id == SchemeVariant.id)
        .filter(
            SchemeVariant.plan == "direct",
            SchemeVariant.option == "growth",
            FundPeriodReturn.period == "3y",
            FundPeriodReturn.as_of_date >= date.today() - GROWTH_MAX_AGE,
        )
    )


def _recent_fees(db: Session):
    """scheme_id, direct_total, direct_base per scheme."""
    return db.query(
        SchemeExpenseRatio.scheme_id, SchemeExpenseRatio.direct_total, SchemeExpenseRatio.direct_base
    ).filter(
        SchemeExpenseRatio.as_of_date >= date.today() - FEES_MAX_AGE
    )


def get_growth_3y(db: Session, scheme_ids: list[int]) -> dict[int, tuple[float, date, date]]:
    """{scheme id: (total growth in per cent, from date, to date)}."""
    rows = _recent_growth_3y(db).filter(SchemeVariant.scheme_id.in_(scheme_ids))
    return {scheme_id: (float(pct), start, end) for scheme_id, pct, start, end in rows}


def get_direct_fees(db: Session, scheme_ids: list[int]) -> dict[int, tuple[float, float]]:
    """{scheme id: (total yearly cost, the fund house's own fee within it)}, in per cent."""
    rows = _recent_fees(db).filter(SchemeExpenseRatio.scheme_id.in_(scheme_ids))
    return {scheme_id: (total, base) for scheme_id, total, base in rows}


def _filtered_schemes(
    db: Session,
    search: str | None = None,
    category: str | None = None,
    amc_name: str | None = None,
    group: str | None = None,
    sub_category: str | None = None,
    min_growth: float | None = None,
    max_fee: float | None = None,
):
    """A fund without a figure never passes a filter on that figure. Figures
    are rounded as the fund cards show them, so a fund shown at 10.0% passes
    "10% or more"."""
    query = (
        db.query(Scheme)
        .join(FundFamily, Scheme.fund_family_id == FundFamily.id)
        .join(AMC, FundFamily.amc_id == AMC.id)
        .filter(HAS_DIRECT_GROWTH)
    )
    if group:
        query = query.filter(Scheme.category.in_(_raw_categories(db, group, sub_category)))
    if search:
        query = query.filter(_name_search_filter(search))
    if category:
        query = query.filter(_category_filter(category))
    if amc_name:
        query = query.filter(AMC.name.ilike(f"%{amc_name}%"))
    if min_growth is not None:
        growth = _recent_growth_3y(db).subquery()
        years = (growth.c.as_of_date - growth.c.anchor_date) / 365.25
        yearly = (func.power(1 + growth.c.return_pct / 100, 1 / years) - 1) * 100
        query = query.filter(
            Scheme.id.in_(select(growth.c.scheme_id).where(func.round(cast(yearly, Numeric), 1) >= min_growth))
        )
    if max_fee is not None:
        fees = _recent_fees(db).subquery()
        query = query.filter(
            Scheme.id.in_(select(fees.c.scheme_id).where(func.round(cast(fees.c.direct_total, Numeric), 2) <= max_fee))
        )
    return query


def list_schemes(
    db: Session, limit: int | None = None, offset: int = 0, sort: FundSort | None = None, **filters
) -> list[Scheme]:
    """`filters` are those of _filtered_schemes. `sort` None means best match
    for a search, else by name. Funds without a figure always come last."""
    search = filters.get("search")
    query = _filtered_schemes(db, **filters).options(
        joinedload(Scheme.fund_family).joinedload(FundFamily.amc), joinedload(Scheme.benchmark)
    )
    if sort == "growth":
        growth = _recent_growth_3y(db).subquery()
        query = query.outerjoin(growth, growth.c.scheme_id == Scheme.id).order_by(
            growth.c.return_pct.desc().nulls_last(), Scheme.name, Scheme.id
        )
    elif sort == "fee":
        fees = _recent_fees(db).subquery()
        query = query.outerjoin(fees, fees.c.scheme_id == Scheme.id).order_by(
            fees.c.direct_total.asc().nulls_last(), Scheme.name, Scheme.id
        )
    elif search and sort is None:
        # Best-matching name first when fuzzy matching is in play; falls
        # back to alphabetical among equally-similar (e.g. exact-substring)
        # results so paging stays stable.
        query = query.order_by(func.word_similarity(search, Scheme.name).desc(), Scheme.name)
    else:
        query = query.order_by(Scheme.name, Scheme.id)
    query = query.offset(offset)
    if limit is not None:
        query = query.limit(limit)
    return query.all()


def count_schemes(db: Session, **filters) -> int:
    return _filtered_schemes(db, **filters).count()


def get_scheme(db: Session, scheme_id: int) -> Scheme | None:
    return (
        db.query(Scheme)
        .options(
            joinedload(Scheme.fund_family).joinedload(FundFamily.amc),
            joinedload(Scheme.benchmark),
            joinedload(Scheme.variants),
        )
        .filter(Scheme.id == scheme_id, HAS_DIRECT_GROWTH)
        .first()
    )


# AMFI lists some funds more than once as Direct Growth. The daily rollup works
# out which entry is the real one and gives only that one returns, so the fund
# page and the fund list show the same plan.
HAS_PERIOD_RETURN = exists().where(FundPeriodReturn.scheme_variant_id == SchemeVariant.id)


def get_variant(db: Session, scheme_id: int, plan: str, option: str) -> SchemeVariant | None:
    return (
        db.query(SchemeVariant)
        .filter(SchemeVariant.scheme_id == scheme_id, SchemeVariant.plan == plan, SchemeVariant.option == option)
        .order_by(HAS_PERIOD_RETURN.desc(), SchemeVariant.id)
        .first()
    )


def get_default_variant(db: Session, scheme_id: int) -> SchemeVariant | None:
    """The variant used when a caller needs "a" NAV series for a scheme
    without the user having picked plan/option — e.g. return correlation
    in the Overlap Engine, which is a scheme-level comparison. Prefers
    direct/growth (the standard comparison basis in fund research); falls
    back to whatever variant exists rather than failing, since even the
    regular plan's returns are highly correlated with direct's (same
    portfolio, a small expense-ratio spread apart)."""
    preferred = get_variant(db, scheme_id, "direct", "growth")
    if preferred is not None:
        return preferred
    return db.query(SchemeVariant).filter(SchemeVariant.scheme_id == scheme_id).first()


def get_default_variant_ids(db: Session, scheme_ids: list[int]) -> list[int]:
    """get_default_variant's choice for many schemes, in one query."""
    rows = (
        db.query(SchemeVariant.scheme_id, SchemeVariant.id, SchemeVariant.plan, SchemeVariant.option)
        .filter(SchemeVariant.scheme_id.in_(scheme_ids))
        .order_by(HAS_PERIOD_RETURN, SchemeVariant.id.desc())
        .all()
    )
    chosen: dict[int, int] = {}
    for scheme_id, variant_id, plan, option in rows:
        if (plan, option) == ("direct", "growth"):
            chosen[scheme_id] = variant_id
        else:
            chosen.setdefault(scheme_id, variant_id)
    return list(chosen.values())


def get_latest_nav(db: Session, scheme_variant_id: int) -> NavHistory | None:
    return (
        db.query(NavHistory)
        .filter(NavHistory.scheme_variant_id == scheme_variant_id)
        .order_by(NavHistory.date.desc())
        .first()
    )


def get_nav_series(db: Session, scheme_variant_id: int) -> pd.Series:
    """NAV history for one scheme variant as a date-indexed pandas Series,
    the shape every `analytics/` function expects. Prices from before a unit
    split are put in today's units, so the split never counts as growth."""
    return in_todays_units(get_published_nav_series(db, scheme_variant_id))


def get_published_nav_series(db: Session, scheme_variant_id: int) -> pd.Series:
    """get_nav_series with each price exactly as published that day. For
    multiplying by the units an investor held on that day."""
    rows = (
        db.query(NavHistory.date, NavHistory.nav)
        .filter(NavHistory.scheme_variant_id == scheme_variant_id)
        .order_by(NavHistory.date)
        .all()
    )
    if not rows:
        return pd.Series(dtype=float)
    series = pd.Series({d: float(v) for d, v in rows})
    series.index = pd.to_datetime(series.index)
    return series.sort_index()


def get_benchmark_series(db: Session, benchmark_id: int) -> pd.Series:
    rows = (
        db.query(BenchmarkHistory.date, BenchmarkHistory.value)
        .filter(BenchmarkHistory.benchmark_id == benchmark_id)
        .order_by(BenchmarkHistory.date)
        .all()
    )
    if not rows:
        return pd.Series(dtype=float)
    series = pd.Series({d: float(v) for d, v in rows})
    series.index = pd.to_datetime(series.index)
    return series.sort_index()


def within_nav_dates(benchmark: pd.Series, nav: pd.Series) -> pd.Series:
    """The part of a benchmark series that falls inside the fund's own NAV
    dates. Index history is shared between funds, so it can reach back years
    before a given fund existed; comparing across that would be wrong."""
    if benchmark.empty or nav.empty:
        return benchmark
    return benchmark.loc[nav.index.min() : nav.index.max()]


def get_benchmark_date_range(db: Session, benchmark_id: int) -> tuple[date | None, date | None]:
    """(earliest, latest) date already stored for this benchmark — a cheap
    aggregate over the (benchmark_id, date) unique index, used by
    lazy_benchmark_backfill.py to compute exactly which sub-range (if any)
    is missing, without loading the whole series just to check coverage.
    """
    row = (
        db.query(func.min(BenchmarkHistory.date), func.max(BenchmarkHistory.date))
        .filter(BenchmarkHistory.benchmark_id == benchmark_id)
        .one()
    )
    return row[0], row[1]


def get_effective_benchmark_id(db: Session, scheme: Scheme, as_of: date | None = None) -> int | None:
    """The benchmark that applied to `scheme` as of `as_of` (default:
    today) — the fund/scheme -> benchmark mapping the benchmark engine
    reads from, checked in this order:

    1. fund_benchmark_history: the row covering `as_of`
       (start_date <= as_of OR start_date IS NULL) AND
       (end_date >= as_of OR end_date IS NULL). This is what lets a
       scheme's benchmark assignment change over time (Section 4) — a
       fund whose benchmark changed on 01-Jan-2024 shows its old benchmark
       for pre-2024 analysis and its new one after, rather than applying
       the current benchmark retroactively.
    2. scheme.benchmark_id, if no fund_benchmark_history rows exist at all
       for this scheme — the legacy pointer, reused as-is rather than
       requiring a mapping row for every scheme before this engine can do
       anything (Section 4: "if benchmark mapping already exists in the
       current fund metadata, reuse it").

    Returns None if neither source has an answer — a scheme with no known
    benchmark, surfaced by the caller as "Benchmark unavailable"
    (Section 13-C), never guessed from its category.
    """
    as_of = as_of or date.today()
    mapping = (
        db.query(FundBenchmarkHistory)
        .filter(
            FundBenchmarkHistory.scheme_id == scheme.id,
            or_(FundBenchmarkHistory.start_date.is_(None), FundBenchmarkHistory.start_date <= as_of),
            or_(FundBenchmarkHistory.end_date.is_(None), FundBenchmarkHistory.end_date >= as_of),
        )
        .order_by(FundBenchmarkHistory.start_date.desc().nulls_last())
        .first()
    )
    if mapping is not None:
        return mapping.benchmark_id

    has_any_mapping = (
        db.query(FundBenchmarkHistory.id).filter(FundBenchmarkHistory.scheme_id == scheme.id).first()
        is not None
    )
    if has_any_mapping:
        return None  # a mapping history exists, but nothing covers `as_of` — honestly unknown, not a fallback
    return scheme.benchmark_id


def get_cached_metrics(
    db: Session, scheme_variant_id: int, metric_names: tuple[str, ...], calc_date: date, analytics_version: str
) -> dict[str, float]:
    """Today's precomputed values for one variant (see
    data_pipeline/orchestration/precompute_metrics.py), keyed by metric
    name. Empty if nothing has been precomputed for this exact
    (variant, calc_date, analytics_version) yet — the caller falls back
    to a live computation in that case, never treats an empty result as
    an error."""
    rows = (
        db.query(FundMetric.metric_name, FundMetric.value)
        .filter(
            FundMetric.scheme_variant_id == scheme_variant_id,
            FundMetric.metric_name.in_(metric_names),
            FundMetric.calc_date == calc_date,
            FundMetric.analytics_version == analytics_version,
        )
        .all()
    )
    return {name: float(value) for name, value in rows}


def get_latest_stored_metrics(
    db: Session, scheme_variant_ids: list[int], metric_names: tuple[str, ...]
) -> dict[int, dict[str, float]]:
    """The newest stored figures for many variants at once, keyed by variant
    id, then metric name. For averages across funds: unlike
    get_cached_metrics, a figure from the last daily run is good enough,
    whatever its date or analytics_version, so a page never slows down
    between midnight, or a version change, and the next run."""
    rows = (
        db.query(FundMetric.scheme_variant_id, FundMetric.metric_name, FundMetric.value)
        .filter(FundMetric.scheme_variant_id.in_(scheme_variant_ids), FundMetric.metric_name.in_(metric_names))
        .order_by(FundMetric.calc_date, FundMetric.id)
        .all()
    )
    stored: dict[int, dict[str, float]] = {}
    for variant_id, name, value in rows:
        stored.setdefault(variant_id, {})[name] = float(value)
    return stored
