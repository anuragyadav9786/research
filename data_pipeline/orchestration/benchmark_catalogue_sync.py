"""Backfills Scheme.benchmark_id for real schemes of every type from AMFI's own
disclosed benchmark (data_pipeline/sources/amfi/fund_performance.py) —
replaces the old manual category->benchmark guessing
(benchmark_curation.py's CATEGORY_BENCHMARK_MAP) with the AMC's own
stated benchmark, scheme by scheme, for every real sub-category AMFI
itself defines (not a hardcoded list — fetched fresh each run via
fetch_subcategories, so a new AMFI sub-category is picked up
automatically).

This is a catalogue sync, not a history backfill: it only creates/updates
`benchmarks` rows (by name) and sets `schemes.benchmark_id` — it never
touches `benchmark_history`. Which indices actually need their TRI
history fetched is a separate, deliberately later decision (see
docs/data-sources.md and this session's own discussion): only the
distinct benchmark names this sync actually assigns to a real scheme,
never a blanket fetch of every index AMFI/NSE/BSE knows about.

Scheme matching is by normalized name (casefold + whitespace-collapsed)
against this platform's own Scheme.name — both ultimately trace back to
AMFI as the source of truth for a scheme's bare name (see parser.py's
module docstring), so this should match cleanly for most real schemes.
An unmatched AMFI scheme name is reported, never silently dropped or
fuzzy-guessed into the wrong scheme.

Real production bug found and fixed via this session's own live probes:
the very first two production runs of this sync (one right after it
shipped, one right after the BSE override below shipped) both silently
matched zero schemes -- not a fetch error, but AMFI returning
validationStatus=SUCCESS with an empty `data` list for every
sub-category. A live probe confirmed why: AMFI's fund-performance report
for "today" (and even "yesterday") isn't published yet -- a ~2-day
publication lag, consistent across sub-categories. See
_resolve_report_date: it steps back day by day (bounded by
_MAX_REPORT_DATE_FALLBACK_DAYS), the same pattern
period_return_rollup.py already uses for its own AMFI endpoint, and the
actual date used is reported back on the result as report_date_used so
this is never silently wrong again.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, timedelta

from sqlalchemy.orm import Session

from app.models.reference import Benchmark, Scheme, SchemeBenchmarkReturns
from data_pipeline.normalization.benchmark_sources import (
    AMFI_NAME_ALIASES,
    DOCUMENTED_BENCHMARKS,
    NAMED_INDEX_BENCHMARKS,
)
from data_pipeline.sources.amfi.fund_performance import (
    INVESTMENT_TYPES,
    RETURN_PERIOD_YEARS,
    FundPerformanceFetchError,
    SchemePerformanceRow,
    SubCategory,
    fetch_scheme_performance,
    fetch_subcategories,
)

# AMFI's fund-performance report for a given calendar date isn't published
# immediately -- confirmed via a real live probe this session: on
# 21-Oct-2026, both 21-Oct and 20-Oct returned SUCCESS with zero rows for
# every real sub-category, while 19-Oct returned real data -- a ~2-day
# lag, not a fetch failure (no exception, just an empty `data` list). A
# sub-category's data becomes available in step with every other
# sub-category's (confirmed the same real lag across 3 real sub-categories
# this session), so resolving the latest usable date against just the
# first sub-category is representative of the whole run. Mirrors the same
# step-back-a-day pattern period_return_rollup.py already uses for its own
# AMFI endpoint, for the same reason (today's data may not exist yet).
_MAX_REPORT_DATE_FALLBACK_DAYS = 7


def _resolve_report_date(target_date: date, investment_type: int, probe_subcategory: SubCategory) -> date | None:
    for offset in range(_MAX_REPORT_DATE_FALLBACK_DAYS + 1):
        attempt_date = target_date - timedelta(days=offset)
        try:
            rows = fetch_scheme_performance(
                investment_type, probe_subcategory.id, attempt_date.strftime("%d-%b-%Y")
            )
        except FundPerformanceFetchError:
            continue
        if rows:
            return attempt_date
    return None

# The benchmark is stored exactly as AMFI discloses it: a BSE index is never
# swapped for its Nifty peer. BSE indices show by name without data until a
# BSE data source exists.
_NSE_PREFIX = ("nifty",)
_BSE_PREFIX = ("bse", "s&p bse")

def _normalize(name: str) -> str:
    return " ".join(name.casefold().split())


def _match_key(name: str) -> str:
    """Ignores the differences seen between how AMFI's report and our own
    catalogue spell one scheme: "(formerly ...)" and segregated-portfolio
    notes, punctuation, spacing ("Multi Cap"/"Multicap"), "&"/"and",
    "June"/"Jun", "Fund of Funds"/"FoF" and Zerodha's "CASE" tag."""
    text = re.sub(r"\(\s*(formerly|erstwhile).*$", "", name.casefold())
    text = re.sub(r"\([^()]*segregated[^()]*\)", "", text)
    if text.startswith("zerodha"):
        text = re.sub(r"\bcase\b", "", text)
    text = re.sub(r"\bjune\b", "jun", text)
    text = re.sub(r"\bapril\b", "apr", text)
    text = re.sub(r"\bfunds? of funds?\b", "fof", text)
    return re.sub(r"[^a-z0-9]", "", text.replace("&", "and"))


def _unique_by_match_key(schemes: list[Scheme]) -> dict[str, Scheme]:
    """Keys shared by two schemes are left out, so a loose match can never
    pick the wrong one."""
    by_key: dict[str, list[Scheme]] = {}
    for scheme in schemes:
        by_key.setdefault(_match_key(scheme.name), []).append(scheme)
    return {key: found[0] for key, found in by_key.items() if len(found) == 1}


def _provider_for(benchmark_name: str) -> str | None:
    normalized = benchmark_name.casefold()
    if normalized.startswith(_NSE_PREFIX):
        return "NSE"
    if normalized.startswith(_BSE_PREFIX):
        return "BSE"
    return None


def _benchmark_type_for(benchmark_name: str) -> str:
    # AMCs write it both ways: "... TRI" and "... Total Return Index".
    return "TRI" if re.search(r"\btri\b|total returns?\b", benchmark_name, re.IGNORECASE) else "PRICE"


@dataclass
class CatalogueSyncResult:
    subcategories_processed: int = 0
    schemes_seen: int = 0
    schemes_matched: int = 0
    # Schemes AMFI does not cover, filled from benchmark_sources.py.
    schemes_filled_from_sources: int = 0
    schemes_unmatched: list[str] = field(default_factory=list)
    benchmarks_created: int = 0
    # {benchmark_name: provider ("NSE" / "BSE" / None)} for every distinct
    # benchmark actually assigned to a real matched scheme this run — the
    # real, bounded "what do we actually need to backfill" list.
    distinct_benchmarks_assigned: dict[str, str | None] = field(default_factory=dict)
    fetch_errors: list[str] = field(default_factory=list)
    # The real report date AMFI actually had data for -- may be a few days
    # before the requested one (see _resolve_report_date). None if no
    # usable date was found at all within the fallback window.
    report_date_used: date | None = None


def _get_or_create_benchmark(
    db: Session, name: str, cache: dict[str, Benchmark], result: CatalogueSyncResult
) -> Benchmark:
    benchmark = cache.get(name)
    if benchmark is None:
        benchmark = Benchmark(
            name=name,
            provider=_provider_for(name),
            symbol=name,
            benchmark_type=_benchmark_type_for(name),
        )
        db.add(benchmark)
        db.flush()
        cache[name] = benchmark
        result.benchmarks_created += 1
    return benchmark


def _save_returns(db: Session, scheme: Scheme, row: SchemePerformanceRow) -> None:
    if row.nav_date is None or not row.benchmark_returns:
        return
    stored = db.get(SchemeBenchmarkReturns, scheme.id)
    if stored is None:
        stored = SchemeBenchmarkReturns(scheme_id=scheme.id)
        db.add(stored)
    stored.as_of_date = row.nav_date
    stored.benchmark_name = row.benchmark
    for years in RETURN_PERIOD_YEARS:
        setattr(stored, f"fund_{years}y", row.direct_returns.get(years))
        setattr(stored, f"benchmark_{years}y", row.benchmark_returns.get(years))


def run_benchmark_catalogue_sync(db: Session, report_date: date | None = None) -> CatalogueSyncResult:
    requested_date = report_date or date.today()
    result = CatalogueSyncResult()

    all_schemes = db.query(Scheme).all()
    schemes_by_normalized_name = {_normalize(s.name): s for s in all_schemes}
    schemes_by_match_key = _unique_by_match_key(all_schemes)
    for our_name, amfi_name in AMFI_NAME_ALIASES.items():
        scheme = schemes_by_normalized_name.get(_normalize(our_name))
        if scheme is not None:
            schemes_by_match_key.setdefault(_match_key(amfi_name), scheme)
    benchmark_by_name: dict[str, Benchmark] = {b.name: b for b in db.query(Benchmark).all()}

    # (investment type, sub-category) for every type AMFI reports on. A type
    # that cannot be listed is reported and does not stop the others.
    targets: list[tuple[int, SubCategory]] = []
    for investment_type, label in INVESTMENT_TYPES.items():
        try:
            subcategories = fetch_subcategories(investment_type)
        except FundPerformanceFetchError as exc:
            result.fetch_errors.append(f"Could not fetch {label} sub-category list: {exc}")
            continue
        if not subcategories:
            result.fetch_errors.append(f"AMFI returned no {label} sub-categories")
        targets.extend((investment_type, sub) for sub in subcategories)
    if not targets:
        return result

    resolved_date = _resolve_report_date(requested_date, *targets[0])
    if resolved_date is None:
        result.fetch_errors.append(
            f"No AMFI fund-performance report had data within {_MAX_REPORT_DATE_FALLBACK_DAYS} days of {requested_date}"
        )
        return result
    result.report_date_used = resolved_date
    report_date_str = resolved_date.strftime("%d-%b-%Y")

    for investment_type, sub in targets:
        result.subcategories_processed += 1
        try:
            rows = fetch_scheme_performance(investment_type, sub.id, report_date_str)
        except FundPerformanceFetchError as exc:
            result.fetch_errors.append(
                f"Could not fetch {INVESTMENT_TYPES[investment_type]} '{sub.name}' (id={sub.id}): {exc}"
            )
            continue

        for row in rows:
            result.schemes_seen += 1
            if not row.benchmark:
                result.schemes_unmatched.append(f"{row.scheme_name} (no benchmark disclosed)")
                continue
            if len(row.benchmark) > Benchmark.name.type.length:
                result.schemes_unmatched.append(f"{row.scheme_name} (benchmark name too long to store)")
                continue

            scheme = schemes_by_normalized_name.get(_normalize(row.scheme_name)) or schemes_by_match_key.get(
                _match_key(row.scheme_name)
            )
            if scheme is None:
                result.schemes_unmatched.append(row.scheme_name)
                continue

            effective_name = row.benchmark
            benchmark = _get_or_create_benchmark(db, effective_name, benchmark_by_name, result)

            scheme.benchmark_id = benchmark.id
            _save_returns(db, scheme, row)
            result.schemes_matched += 1
            result.distinct_benchmarks_assigned[effective_name] = benchmark.provider

    sourced = {name: entry[0] for name, entry in DOCUMENTED_BENCHMARKS.items()} | NAMED_INDEX_BENCHMARKS
    for name, benchmark_name in sourced.items():
        scheme = schemes_by_normalized_name.get(_normalize(name))
        if scheme is None or scheme.benchmark_id is not None:
            continue
        scheme.benchmark_id = _get_or_create_benchmark(db, benchmark_name, benchmark_by_name, result).id
        result.schemes_filled_from_sources += 1

    db.commit()
    return result
