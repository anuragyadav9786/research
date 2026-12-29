"""Entry point for the daily NAV refresh (Section 29 Phase 13 automation).

Wired to .github/workflows/daily-nav-ingestion.yml, run as:

    python -m data_pipeline.orchestration.daily_pipeline

with DATABASE_URL pointing at the same database the backend uses.
"""
from __future__ import annotations

import os
import sys

# Run via `python -m data_pipeline.orchestration.daily_pipeline` from the
# repo root, so backend/ (holding the `app` package) isn't on sys.path
# unless added explicitly — mirrors the same bootstrap already used by
# backend/conftest.py and database/migrations/env.py.
_BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "backend"))
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)

from app.core.database import SessionLocal  # noqa: E402
from data_pipeline.ingestion.nav_ingestion import run_amfi_nav_ingestion  # noqa: E402
from data_pipeline.orchestration.benchmark_catalogue_sync import run_benchmark_catalogue_sync  # noqa: E402
from data_pipeline.orchestration.expense_ratio_sync import run_expense_ratio_sync  # noqa: E402
from data_pipeline.orchestration.period_return_rollup import run_period_return_rollup  # noqa: E402
from data_pipeline.orchestration.precompute_metrics import run_precompute  # noqa: E402
from data_pipeline.orchestration.recent_nav_catchup import latest_nav_dates, run_recent_nav_catchup  # noqa: E402


def _report_prices(new_today: int, catchup, dates) -> None:
    """Says in the log, and on the run's own page on GitHub, how many prices
    were saved. A green tick alone only means nothing crashed."""
    lines = [f"New prices from today's AMFI file: {new_today}"]
    lines += [f"Filled in for {day:%d %b %Y}: {count}" for day, count in sorted(catchup.filled_by_date.items())]
    lines += [f"Funds with prices up to {day:%d %b %Y}: {count}" for day, count in dates]
    if catchup.fetch_errors:
        print("::warning::Could not check every missed day: " + "; ".join(catchup.fetch_errors))
    print("\n".join(lines))
    if summary_path := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary_path, "a", encoding="utf-8") as summary:
            summary.write("### Prices of funds people have opened\n\n" + "\n".join(f"- {line}" for line in lines) + "\n")


def main() -> None:
    db = SessionLocal()
    try:
        run = run_amfi_nav_ingestion(db)
        onboarding = getattr(run, "onboarding_summary", None)
        onboarding_msg = ""
        if onboarding is not None:
            onboarding_msg = (
                f" | onboarded: amcs={onboarding.amcs_created} fund_families={onboarding.fund_families_created} "
                f"schemes={onboarding.schemes_created} variants={onboarding.variants_created} "
                f"skipped={len(onboarding.skipped)}"
            )
            if onboarding.skipped:
                from collections import Counter

                reason_counts = Counter(s.reason for s in onboarding.skipped)
                onboarding_msg += " (" + ", ".join(f"{r}={c}" for r, c in reason_counts.most_common()) + ")"
                for sample in onboarding.skipped[:5]:
                    print(f"  skip sample: code={sample.scheme_code!r} name={sample.scheme_name!r} reason={sample.reason!r}")
        print(
            f"NAV ingestion run {run.id}: status={run.status} "
            f"downloaded={run.records_downloaded} accepted={run.records_accepted} "
            f"rejected={run.records_rejected}"
            + (f" error={run.error_message}" if run.error_message else "")
            + onboarding_msg
        )

        # Runs even if NAVAll.txt failed, since it uses a different AMFI
        # address and can supply the same NAVs.
        catchup = run_recent_nav_catchup(db)
        _report_prices(run.records_accepted, catchup, latest_nav_dates(db))

        # Needs no prices, so it runs whatever happened above.
        fees = run_expense_ratio_sync(db)
        print(f"Yearly fees: seen={fees.schemes_seen} saved={fees.saved} unmatched={len(fees.unmatched)}")
        if fees.fetch_errors:
            print("::warning::" + "; ".join(fees.fetch_errors))

        # Only worth recomputing analytics against a NAV set that just
        # updated cleanly — a failed ingestion run means today's nav_history
        # is whatever yesterday's precompute already saw, so skip re-doing
        # that work rather than pointlessly re-running it.
        if run.status == "success":
            precompute = run_precompute(db)
            print(
                f"Metrics precompute: variants_processed={precompute.variants_processed} "
                f"variants_skipped_no_history={precompute.variants_skipped_no_history} "
                f"metrics_written={precompute.metrics_written}"
            )

            # Runs BEFORE the screener rollup below: that rollup's
            # eligibility filter requires a fresh Scheme.benchmark_id,
            # which only this sync sets (see benchmark_catalogue_sync.py
            # and period_return_rollup.py's module docstring). Cheap
            # (one AMFI call per sub-category) and idempotent — safe to
            # run daily even though a scheme's disclosed benchmark rarely
            # changes, so a real re-benchmarking event is picked up
            # automatically rather than requiring a manual re-run.
            catalogue = run_benchmark_catalogue_sync(db)
            catalogue_msg = (
                f"Benchmark catalogue sync: report_date_used={catalogue.report_date_used} "
                f"subcategories={catalogue.subcategories_processed} "
                f"schemes_seen={catalogue.schemes_seen} schemes_matched={catalogue.schemes_matched} "
                f"filled_from_sources={catalogue.schemes_filled_from_sources} "
                f"unmatched={len(catalogue.schemes_unmatched)} benchmarks_created={catalogue.benchmarks_created} "
                f"distinct_benchmarks={len(catalogue.distinct_benchmarks_assigned)}"
            )
            if catalogue.fetch_errors:
                catalogue_msg += " | fetch_errors=" + "; ".join(catalogue.fetch_errors)
            print(catalogue_msg)
            for name in sorted(catalogue.schemes_unmatched):
                print(f"  unmatched AMFI scheme: {name}")

            # Independent of the above: fetches its own NAV snapshots
            # directly (today's + one per lookback period) rather than
            # reading nav_history, so it runs regardless of whether this
            # scheme's history has ever been backfilled — see
            # period_return_rollup.py's module docstring.
            screener = run_period_return_rollup(db)
            screener_msg = (
                f"Fund screener rollup: eligible_variants={screener.eligible_variant_count} "
                f"as_of={screener.as_of_date} returns_written={screener.returns_computed}"
            )
            if screener.periods_unavailable:
                screener_msg += " | unavailable_by_period=" + ", ".join(
                    f"{p}={c}" for p, c in screener.periods_unavailable.items()
                )
            if screener.fetch_errors:
                screener_msg += " | fetch_errors=" + "; ".join(screener.fetch_errors)
            print(screener_msg)
    finally:
        db.close()


if __name__ == "__main__":
    main()
