"""Daily rollup for the fund list and screener: 1m/3m/6m/1y/3y/5y point-to-point returns
for every eligible scheme_variant, into fund_period_returns.

Design (see the plan this was agreed against): rather than storing a NAV
time series to compute these returns, each run fetches ONLY the exact NAV
points it needs — today's whole-universe snapshot, plus one snapshot per
lookback period's anchor date (data_pipeline/sources/amfi/
portal_history.py) — computes return_pct = nav_today / nav_anchor - 1 for
every eligible scheme directly from those two in-memory dicts, and
discards the snapshots once done. Nothing beyond the computed return
itself is persisted, so storage is bounded at
(eligible scheme count x 6 periods) regardless of how long this runs.

Eligible scope: every Direct Plan + Growth option fund, for the fund list.
The snapshots already hold all of them. The screener shows only equity
funds and picks those out itself (see fund_screener_service.py).

Anchor dates are computed by calendar months (1/3/6/12/36/60 months back
from today), clamped to the target month's real last day when today's
day-of-month doesn't exist there (e.g. 31-Oct minus 1 month -> 30-Sep,
not an invalid 31-Sep) — see _months_before. A weekend/holiday anchor
date (no NAV published) steps back one day at a time, up to
_MAX_FALLBACK_DAYS, before being treated as genuinely unavailable.

Two things in AMFI's data would make a return wrong, and are handled here:
- Several "Direct Growth" entries for one fund (see _main_variants). Only the
  main one gets rows, so a reader never has to choose.
- Units split between the two dates (see analytics/unit_splits.py). The split
  is taken out when the fund's stored daily prices show it. Otherwise there is
  no row: no figure is better than a wrong one.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

import pandas as pd
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from analytics.unit_splits import is_believable, split_factor
from app.models.reference import SchemeVariant
from app.models.timeseries import FundPeriodReturn, NavHistory
from data_pipeline.sources.amfi.portal_history import (
    PortalHistoryFetchError,
    fetch_portal_history_for_date,
    parse_portal_history_navs,
)
from data_pipeline.storage.database_writer import get_or_create_data_source, write_period_returns

DATA_SOURCE_NAME = "AMFI Portal NAV History (fund screener daily rollup)"
DATA_SOURCE_URL = "https://portal.amfiindia.com/DownloadNAVHistoryReport_Po.aspx"

# (period key, months back) — the six windows the fund screener shows.
PERIODS: tuple[tuple[str, int], ...] = (
    ("1m", 1),
    ("3m", 3),
    ("6m", 6),
    ("1y", 12),
    ("3y", 36),
    ("5y", 60),
)

_MAX_FALLBACK_DAYS = 7
# On a non-trading day (weekend/market holiday), AMFI still publishes NAV
# for accrual-priced categories (Overnight/Liquid/debt ETFs — maybe ~600
# rows) even though equity and most debt funds have genuinely nothing
# that day — confirmed via a real live request for a real Saturday in
# this session. A full trading day's universe is ~8,000+ rows, so a
# response below this threshold is treated the same as empty (step back
# further) rather than accepted as "the real snapshot for this date" —
# otherwise a weekend/holiday anchor silently reports most schemes as
# DATA_UNAVAILABLE instead of falling back to the last real trading day.
_MIN_USABLE_ROW_COUNT = 1000
# Entries of one fund priced within 5% of the highest have grown alike, so they
# are all real growth plans and the price alone no longer tells which is which.
_SAME_PRICE = 0.95


@dataclass
class RollupResult:
    eligible_variant_count: int
    as_of_date: date | None = None
    returns_computed: int = 0
    periods_unavailable: dict[str, int] | None = None  # period -> count of eligible schemes with no computable return
    fetch_errors: list[str] | None = None


def _months_before(d: date, months: int) -> date:
    """`d` minus `months` calendar months, clamping the day to the target
    month's real length (31-Oct minus 1 month -> 30-Sep, not 31-Sep)."""
    total_months = d.year * 12 + (d.month - 1) - months
    year, month0 = divmod(total_months, 12)
    month = month0 + 1
    # Days in `month` of `year`: first day of the NEXT month, minus one day.
    if month == 12:
        next_month_first = date(year + 1, 1, 1)
    else:
        next_month_first = date(year, month + 1, 1)
    days_in_month = (next_month_first - timedelta(days=1)).day
    return date(year, month, min(d.day, days_in_month))


def _eligible_variants(db: Session) -> dict[str, tuple[int, int]]:
    """{amfi_code: (scheme_variant_id, scheme_id)} for Direct Plan + Growth
    option scheme_variants."""
    rows = db.execute(
        select(SchemeVariant.amfi_code, SchemeVariant.id, SchemeVariant.scheme_id).where(
            SchemeVariant.plan == "direct",
            SchemeVariant.option == "growth",
            SchemeVariant.amfi_code.is_not(None),
        )
    ).all()

    return {amfi_code: (variant_id, scheme_id) for amfi_code, variant_id, scheme_id in rows}


def _main_variants(eligible: dict[str, tuple[int, int]], navs: dict[str, float]) -> dict[str, int]:
    """{amfi_code: scheme_variant_id} with one entry for each fund.

    AMFI lists some funds more than once as Direct Growth: plans holding
    unclaimed money, parts split off after a default, and entries that do pay
    money out. The plan an investor would buy has the highest price, because
    it has been growing the longest and has never paid anything out.

    Among near-equal prices the lowest is kept: a plan only for provident
    funds and trusts charges a little less, so it is priced a little higher
    (Kotak Gilt Fund)."""
    by_scheme: dict[int, list[tuple[float, int, str]]] = {}
    for amfi_code, (variant_id, scheme_id) in eligible.items():
        if navs.get(amfi_code):
            by_scheme.setdefault(scheme_id, []).append((navs[amfi_code], variant_id, amfi_code))

    main: dict[str, int] = {}
    for entries in by_scheme.values():
        highest = max(nav for nav, _, _ in entries)
        _, variant_id, amfi_code = min(entry for entry in entries if entry[0] >= highest * _SAME_PRICE)
        main[amfi_code] = variant_id
    return main


def _stored_prices(db: Session, variant_id: int, start: date, end: date) -> pd.Series:
    rows = (
        db.query(NavHistory.date, NavHistory.nav)
        .filter(NavHistory.scheme_variant_id == variant_id, NavHistory.date.between(start, end))
        .order_by(NavHistory.date)
        .all()
    )
    return pd.Series([float(nav) for _, nav in rows], index=[d for d, _ in rows], dtype=float)


def _fetch_with_fallback(target_date: date) -> tuple[date, dict[str, float]] | None:
    """Try `target_date`, then step back one day at a time (weekends,
    market holidays have no published NAV) up to _MAX_FALLBACK_DAYS.
    Returns (actual_date_used, {scheme_code: nav}), or None if nothing
    was found within the fallback window."""
    for offset in range(_MAX_FALLBACK_DAYS + 1):
        attempt_date = target_date - timedelta(days=offset)
        try:
            raw = fetch_portal_history_for_date(attempt_date)
        except PortalHistoryFetchError:
            continue
        navs = parse_portal_history_navs(raw)
        if len(navs) >= _MIN_USABLE_ROW_COUNT:
            return attempt_date, navs
    return None


def _remove_wrong_returns(
    db: Session, eligible: dict[str, tuple[int, int]], main: dict[str, int], unclear: list[tuple[int, str]]
) -> None:
    """Rows from earlier runs that this one would not write: writing replaces a
    row but never removes one."""
    main_ids = set(main.values())
    with_main = {scheme_id for variant_id, scheme_id in eligible.values() if variant_id in main_ids}
    others = [v for v, scheme_id in eligible.values() if scheme_id in with_main and v not in main_ids]
    if others:
        db.execute(delete(FundPeriodReturn).where(FundPeriodReturn.scheme_variant_id.in_(others)))
    for variant_id, period in unclear:
        db.execute(
            delete(FundPeriodReturn).where(
                FundPeriodReturn.scheme_variant_id == variant_id, FundPeriodReturn.period == period
            )
        )


def run_period_return_rollup(db: Session, today: date | None = None) -> RollupResult:
    today = today or date.today()
    eligible = _eligible_variants(db)
    result = RollupResult(eligible_variant_count=len(eligible), as_of_date=today)
    if not eligible:
        return result

    fetch_errors: list[str] = []
    periods_unavailable: dict[str, int] = {}

    today_snapshot = _fetch_with_fallback(today)
    if today_snapshot is None:
        fetch_errors.append(f"Could not fetch today's ({today}) NAV snapshot within fallback window")
        result.fetch_errors = fetch_errors
        return result
    today_actual_date, today_navs = today_snapshot

    main = _main_variants(eligible, today_navs)
    source = get_or_create_data_source(db, DATA_SOURCE_NAME, DATA_SOURCE_URL, "amfi")
    rows: list[dict] = []
    # Funds already seen to have an unbelievable return. The periods are in
    # order of length, so a split shows up in the shorter one first, and a long
    # period's growth cannot then hide it.
    doubtful: set[int] = set()
    unclear: list[tuple[int, str]] = []

    for period, months_back in PERIODS:
        anchor_target = _months_before(today, months_back)
        anchor_snapshot = _fetch_with_fallback(anchor_target)
        if anchor_snapshot is None:
            fetch_errors.append(f"Could not fetch {period} anchor ({anchor_target}) NAV snapshot within fallback window")
            periods_unavailable[period] = len(eligible)
            continue
        anchor_actual_date, anchor_navs = anchor_snapshot

        missing_for_period = 0
        for amfi_code, variant_id in main.items():
            nav_today = today_navs[amfi_code]
            nav_anchor = anchor_navs.get(amfi_code)
            if nav_anchor is None or nav_anchor <= 0:
                missing_for_period += 1
                continue
            ratio = nav_today / nav_anchor
            if variant_id in doubtful or not is_believable(ratio):
                doubtful.add(variant_id)
                ratio /= split_factor(_stored_prices(db, variant_id, anchor_actual_date, today_actual_date))
                if not is_believable(ratio):
                    unclear.append((variant_id, period))
                    missing_for_period += 1
                    continue
            rows.append(
                {
                    "scheme_variant_id": variant_id,
                    "period": period,
                    "return_pct": round((ratio - 1) * 100, 4),
                    "as_of_date": today_actual_date,
                    "anchor_date": anchor_actual_date,
                }
            )
        missing_for_period += len(eligible) - len(main)
        if missing_for_period:
            periods_unavailable[period] = missing_for_period

    result.returns_computed = write_period_returns(db, source, rows)
    _remove_wrong_returns(db, eligible, main, unclear)
    db.commit()
    result.periods_unavailable = periods_unavailable
    result.fetch_errors = fetch_errors or None
    return result
