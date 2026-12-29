"""Missed-day catch-up against the real local Postgres (Phase 2 seed data
must be loaded). Only the AMFI request is replaced."""
from datetime import date, datetime, timedelta, timezone

import pytest

import data_pipeline.orchestration.recent_nav_catchup as catchup_module
from app.core.database import SessionLocal
from app.models.reference import SchemeVariant
from app.models.timeseries import DataSource, NavHistory
from data_pipeline.orchestration.recent_nav_catchup import run_recent_nav_catchup
from data_pipeline.sources.amfi.portal_history import PortalHistoryFetchError

TODAY = date(2099, 1, 15)  # a Thursday, clear of any seeded history
MISSED = date(2099, 1, 13)


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.close()


@pytest.fixture
def variants(db):
    """One opened fund with every recent weekday except MISSED, and one nobody has opened."""
    opened, unopened = (
        db.query(SchemeVariant)
        .filter(SchemeVariant.plan == "direct", SchemeVariant.option == "growth", SchemeVariant.amfi_code.isnot(None))
        .order_by(SchemeVariant.id)
        .limit(2)
    )
    opened.nav_history_backfilled_at = datetime.now(timezone.utc)
    source_id = db.query(DataSource.id).first()[0]
    for offset in range(1, catchup_module.LOOKBACK_DAYS + 1):
        day = TODAY - timedelta(days=offset)
        if day.weekday() < 5 and day != MISSED:
            db.add(NavHistory(scheme_variant_id=opened.id, date=day, nav=100, source_id=source_id))
    db.commit()
    yield opened, unopened
    db.query(NavHistory).filter(NavHistory.date >= date(2098, 1, 1)).delete()
    opened.nav_history_backfilled_at = None
    db.commit()


def _nav(db, variant, day):
    row = db.query(NavHistory).filter_by(scheme_variant_id=variant.id, date=day).one_or_none()
    return None if row is None else float(row.nav)


def test_fills_only_the_missed_day_and_only_for_opened_funds(db, variants, monkeypatch):
    opened, unopened = variants
    asked = []

    def fetch(day):
        asked.append(day)
        return "".join(f"{v.amfi_code};X;Direct Plan;Growth;-;;123.45;{day:%d-%b-%Y}\n" for v in variants)

    monkeypatch.setattr(catchup_module, "fetch_portal_history_for_date", fetch)

    result = run_recent_nav_catchup(db, today=TODAY)

    assert asked == [MISSED]
    assert result.filled_by_date == {MISSED: 1}
    assert _nav(db, opened, MISSED) == 123.45
    assert _nav(db, unopened, MISSED) is None

    asked.clear()
    assert run_recent_nav_catchup(db, today=TODAY).filled_by_date == {}
    assert asked == []  # nothing left to ask for


def test_a_holiday_response_stores_nothing(db, variants, monkeypatch):
    opened, _ = variants
    # AMFI answering with an earlier day's NAV must not be stored as MISSED's.
    monkeypatch.setattr(
        catchup_module,
        "fetch_portal_history_for_date",
        lambda day: f"{opened.amfi_code};X;Direct Plan;Growth;-;;123.45;12-Jan-2099\n",
    )
    assert run_recent_nav_catchup(db, today=TODAY).filled_by_date == {}
    assert _nav(db, opened, MISSED) is None


def test_gives_up_when_the_portal_is_down_without_failing_the_run(db, variants, monkeypatch):
    opened, _ = variants
    db.query(NavHistory).filter(NavHistory.scheme_variant_id == opened.id, NavHistory.date >= date(2099, 1, 5)).delete()
    db.commit()

    def down(day):
        raise PortalHistoryFetchError("down")

    monkeypatch.setattr(catchup_module, "fetch_portal_history_for_date", down)
    result = run_recent_nav_catchup(db, today=TODAY)
    assert len(result.fetch_errors) == 3
    assert result.filled_by_date == {}
