"""Fills recent trading days the daily NAV run missed.

NAVAll.txt only ever holds each fund's latest NAV. GitHub can start the
scheduled run many hours late, so two runs can straddle a whole trading day
and that day is never seen (it happened on 1 and 14 December 2026). AMFI can
also publish some NAVs after the day's run. Nothing repaired either case:
lazy_nav_backfill.py only looks for holes longer than 20 days.

Each run therefore lists the weekdays in the last LOOKBACK_DAYS that a
tracked fund has no NAV for, and asks AMFI's portal for just those dates.
Market holidays are asked for again each day, which is a few small requests.
Only funds someone has opened are filled, as in scheme_mapping.py.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, timedelta

from sqlalchemy import text
from sqlalchemy.orm import Session

from data_pipeline.sources.amfi.portal_history import (
    PORTAL_HISTORY_URL,
    PortalHistoryFetchError,
    fetch_portal_history_for_date,
    parse_portal_history_navs,
)
from data_pipeline.storage.database_writer import get_or_create_data_source, write_nav_points

DATA_SOURCE_NAME = "AMFI Portal NAV History (missed-day catch-up)"
LOOKBACK_DAYS = 45
# If the portal is down, give up rather than wait out a timeout per date.
_MAX_CONSECUTIVE_FAILURES = 3

_TRACKED = "v.plan = 'direct' AND v.option = 'growth' AND v.nav_history_backfilled_at IS NOT NULL"


@dataclass
class CatchupResult:
    filled_by_date: dict[date, int] = field(default_factory=dict)
    fetch_errors: list[str] = field(default_factory=list)


def _missing_by_date(db: Session, today: date) -> dict[date, dict[str, int]]:
    """{date: {amfi_code: variant_id}} for weekdays before `today` with no
    stored NAV, ignoring dates before a fund's first NAV."""
    rows = db.execute(
        text(
            f"""
            SELECT d.day::date, v.amfi_code, v.id
            FROM scheme_variants v
            JOIN LATERAL (
                SELECT min(date) AS first_date FROM nav_history WHERE scheme_variant_id = v.id
            ) f ON true
            CROSS JOIN generate_series(CAST(:start AS date), CAST(:end AS date), interval '1 day') AS d(day)
            WHERE {_TRACKED} AND v.amfi_code IS NOT NULL
              AND extract(isodow FROM d.day) < 6
              AND d.day > f.first_date
              AND NOT EXISTS (
                  SELECT 1 FROM nav_history n WHERE n.scheme_variant_id = v.id AND n.date = d.day::date
              )
            """
        ),
        {"start": today - timedelta(days=LOOKBACK_DAYS), "end": today - timedelta(days=1)},
    ).all()
    missing: dict[date, dict[str, int]] = defaultdict(dict)
    for day, amfi_code, variant_id in rows:
        missing[day][amfi_code] = variant_id
    return missing


def run_recent_nav_catchup(db: Session, today: date | None = None) -> CatchupResult:
    result = CatchupResult()
    missing = _missing_by_date(db, today or date.today())
    if not missing:
        return result

    source = get_or_create_data_source(db, DATA_SOURCE_NAME, PORTAL_HISTORY_URL, "amfi")
    db.commit()

    failures = 0
    for day in sorted(missing, reverse=True):
        try:
            navs = parse_portal_history_navs(fetch_portal_history_for_date(day), only_date=day)
        except PortalHistoryFetchError as exc:
            result.fetch_errors.append(str(exc))
            failures += 1
            if failures == _MAX_CONSECUTIVE_FAILURES:
                break
            continue
        failures = 0

        filled = sum(
            write_nav_points(db, source, variant_id, [(day, navs[code])])
            for code, variant_id in missing[day].items()
            if code in navs
        )
        db.commit()
        if filled:
            result.filled_by_date[day] = filled
    return result


def latest_nav_dates(db: Session) -> list[tuple[date, int]]:
    """How many tracked funds are up to date as of each date, newest first."""
    rows = db.execute(
        text(
            f"""
            SELECT latest, count(*) FROM (
                SELECT max(n.date) AS latest FROM scheme_variants v
                JOIN nav_history n ON n.scheme_variant_id = v.id
                WHERE {_TRACKED} GROUP BY v.id
            ) t GROUP BY latest ORDER BY latest DESC
            """
        )
    ).all()
    return [(latest, count) for latest, count in rows]
