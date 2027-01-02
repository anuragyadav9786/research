"""End-to-end test of the fund screener's daily rollup against the real
local Postgres database (Phase 2 seed data must be loaded — see
seed_sample_data.py: 4 schemes x direct plan, option=growth
always, 3 equity + 1 debt, each with a distinct amfi_code "SMP<code>R/D<n>").
The network fetch is monkeypatched — this sandbox's outbound access to
portal.amfiindia.com, while confirmed working earlier this session, isn't
exercised on every test run — but eligibility filtering, anchor-date
math, return computation, and the real upsert-with-overwrite write all
run for real against Postgres.
"""
from datetime import date, timedelta

import pytest

import data_pipeline.orchestration.period_return_rollup as rollup_module
from app.core.database import SessionLocal
from app.models.reference import SchemeVariant
from app.models.timeseries import FundPeriodReturn, NavHistory
from app.repositories.fund_repository import (
    get_default_variant_ids,
    get_nav_series,
    get_published_nav_series,
    get_variant,
)
from data_pipeline.orchestration.period_return_rollup import (
    PERIODS,
    _eligible_variants,
    _fetch_with_fallback,
    _months_before,
    run_period_return_rollup,
)


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.close()


@pytest.fixture
def seeded_variants(db):
    variants = db.query(SchemeVariant).filter(SchemeVariant.amfi_code.like("SMP%")).all()
    assert variants, "requires Phase 2 seed data to be loaded"
    yield variants
    ids = [v.id for v in variants]
    db.query(FundPeriodReturn).filter(FundPeriodReturn.scheme_variant_id.in_(ids)).delete(synchronize_session=False)
    db.commit()


def test_months_before_handles_month_length_and_leap_years():
    assert _months_before(date(2026, 10, 20), 1) == date(2026, 9, 20)
    assert _months_before(date(2026, 10, 20), 12) == date(2025, 10, 20)
    # 31-Oct minus 1 month -> clamped to Sep's real last day (30), not an
    # invalid "31-Sep".
    assert _months_before(date(2026, 10, 31), 1) == date(2026, 9, 30)
    # 31-Mar-2024 minus 1 month -> Feb 2024 is a leap year, real last day 29.
    assert _months_before(date(2024, 3, 31), 1) == date(2024, 2, 29)


def test_eligible_variants_are_every_direct_growth_fund(seeded_variants, db):
    debt = next(v for v in seeded_variants if v.scheme.category.lower().startswith("debt"))
    original = debt.scheme.benchmark_id
    try:
        debt.scheme.benchmark_id = None
        # A Regular Plan row left over from before Direct-only must not count.
        db.add(SchemeVariant(scheme_id=debt.scheme_id, plan="regular", option="growth", amfi_code="ROLLREG001"))
        db.commit()

        eligible = _eligible_variants(db)

        # Neither being a debt fund nor having no benchmark leaves a fund out.
        assert {v.amfi_code for v in seeded_variants if v.plan == "direct"} <= eligible.keys()
        assert "ROLLREG001" not in eligible
    finally:
        debt.scheme.benchmark_id = original
        db.query(SchemeVariant).filter(SchemeVariant.amfi_code == "ROLLREG001").delete()
        db.commit()


def test_rollup_computes_real_returns_and_overwrites_on_rerun(seeded_variants, db, monkeypatch):
    today = date(2026, 10, 20)
    # One direct+growth, non-debt seeded variant to track through the run.
    tracked = next(v for v in seeded_variants if v.plan == "direct" and not v.scheme.category.lower().startswith("debt"))

    all_eligible_codes = _eligible_variants(db).keys()

    # today = 100, every anchor date = 80 -> every period's return is +25%
    # for every eligible scheme, so the full "every eligible x every
    # period" count below is meaningful.
    def _fake_fetch(target_date: date):
        value = 100.0 if target_date == today else 80.0
        navs = {code: value for code in all_eligible_codes}
        return target_date, navs

    monkeypatch.setattr(rollup_module, "_fetch_with_fallback", _fake_fetch)

    result = run_period_return_rollup(db, today=today)

    assert result.as_of_date == today
    assert result.returns_computed == len(PERIODS) * result.eligible_variant_count

    rows = (
        db.query(FundPeriodReturn)
        .filter(FundPeriodReturn.scheme_variant_id == tracked.id)
        .order_by(FundPeriodReturn.period)
        .all()
    )
    assert {r.period for r in rows} == {p for p, _ in PERIODS}
    for row in rows:
        assert float(row.return_pct) == pytest.approx(25.0)
        assert row.as_of_date == today

    # Re-running with a DIFFERENT value must overwrite, not accumulate --
    # same convention as fund_metrics.
    def _fake_fetch_v2(target_date: date):
        navs = {tracked.amfi_code: (110.0 if target_date == today else 100.0)}
        return target_date, navs

    monkeypatch.setattr(rollup_module, "_fetch_with_fallback", _fake_fetch_v2)
    run_period_return_rollup(db, today=today)

    rows_after = (
        db.query(FundPeriodReturn).filter(FundPeriodReturn.scheme_variant_id == tracked.id).all()
    )
    assert len(rows_after) == len(PERIODS)  # still one row per period, not doubled
    for row in rows_after:
        assert float(row.return_pct) == pytest.approx(10.0)


def test_rollup_handles_missing_anchor_gracefully(seeded_variants, db, monkeypatch):
    today = date(2026, 10, 20)

    def _fake_fetch(target_date: date):
        if target_date == today:
            return today, {v.amfi_code: 100.0 for v in seeded_variants}
        return None  # every anchor date "fails" (e.g. fetch errors every time)

    monkeypatch.setattr(rollup_module, "_fetch_with_fallback", _fake_fetch)

    result = run_period_return_rollup(db, today=today)

    assert result.returns_computed == 0
    assert result.periods_unavailable is not None
    assert all(count == result.eligible_variant_count for count in result.periods_unavailable.values())


def test_fetch_with_fallback_skips_a_weekend_only_accrual_snapshot(monkeypatch):
    """Real bug found via a live run against the real AMFI portal: a
    Saturday returns a real, non-empty response (~600 rows, Overnight/
    Liquid-only — those categories price daily even on non-trading days)
    but is missing the whole equity/most-debt universe. Must be treated
    the same as empty and fall back further, not accepted as-is."""
    saturday = date(2026, 9, 19)
    friday = date(2026, 9, 18)

    # fetch_portal_history_for_date returns a marker string carrying the
    # date it was asked for; parse_portal_history_navs decodes that same
    # marker back into a per-date dict -- together they stand in for a
    # real round trip without a network call.
    monkeypatch.setattr(rollup_module, "fetch_portal_history_for_date", lambda target_date: str(target_date))
    monkeypatch.setattr(
        rollup_module,
        "parse_portal_history_navs",
        lambda raw_text: (
            {f"CODE{i}": 1.0 for i in range(1500)}  # friday: a real, full-sized universe
            if raw_text == str(friday)
            else {"145481": 1478.0}  # saturday: a real but accrual-only (undersized) snapshot
        ),
    )

    result = _fetch_with_fallback(saturday)

    assert result is not None
    actual_date, navs = result
    assert actual_date == friday  # stepped back past the undersized Saturday snapshot
    assert len(navs) == 1500


TODAY = date(2026, 10, 20)


@pytest.fixture
def entries(seeded_variants, db):
    """The direct growth entry of a seeded fund, and two more for that fund."""
    first = next(v for v in seeded_variants if v.plan == "direct" and v.option == "growth")
    extra = [
        SchemeVariant(scheme_id=first.scheme_id, plan="direct", option="growth", amfi_code=code)
        for code in ("ROLLX1", "ROLLX2")
    ]
    db.add_all(extra)
    db.commit()
    ids = [v.id for v in extra]
    yield first, *extra
    db.rollback()
    db.query(FundPeriodReturn).filter(FundPeriodReturn.scheme_variant_id.in_(ids)).delete(synchronize_session=False)
    db.query(SchemeVariant).filter(SchemeVariant.id.in_(ids)).delete(synchronize_session=False)
    db.commit()


def _run(db, monkeypatch, today_navs, anchor_navs):
    monkeypatch.setattr(
        rollup_module, "_fetch_with_fallback", lambda d: (d, today_navs if d == TODAY else anchor_navs)
    )
    return run_period_return_rollup(db, today=TODAY)


def _returns(db, variant):
    rows = db.query(FundPeriodReturn).filter(FundPeriodReturn.scheme_variant_id == variant.id).all()
    return {r.period: float(r.return_pct) for r in rows}


def test_only_the_main_entry_of_a_fund_gets_returns(entries, db, monkeypatch):
    """JM Liquid Fund: plans holding unclaimed money stay at one price, and
    their 0% was shown as the fund's growth."""
    first, unclaimed, main = entries
    # What an earlier run left behind for the wrong entry.
    source = rollup_module.get_or_create_data_source(
        db, rollup_module.DATA_SOURCE_NAME, rollup_module.DATA_SOURCE_URL, "amfi"
    )
    stale = {"period": "3y", "return_pct": 0.0, "as_of_date": TODAY, "anchor_date": date(2023, 10, 20)}
    rollup_module.write_period_returns(db, source, [{**stale, "scheme_variant_id": unclaimed.id}])
    db.commit()

    _run(
        db,
        monkeypatch,
        {first.amfi_code: 20.0, unclaimed.amfi_code: 10.0, main.amfi_code: 78.9},
        {first.amfi_code: 19.0, unclaimed.amfi_code: 10.0, main.amfi_code: 64.7},
    )

    assert _returns(db, unclaimed) == {}
    assert _returns(db, first) == {}
    assert _returns(db, main)["3y"] == pytest.approx((78.9 / 64.7 - 1) * 100, abs=0.001)
    # The fund page and the comparison follow the same entry as the list.
    assert get_variant(db, first.scheme_id, "direct", "growth").id == main.id
    assert get_default_variant_ids(db, [first.scheme_id]) == [main.id]


def test_a_slightly_dearer_plan_for_trusts_is_not_the_main_one(entries, db, monkeypatch):
    """Kotak Gilt Fund, with a third entry that stays at one price."""
    first, trusts, third = entries
    navs = {first.amfi_code: 112.6087, trusts.amfi_code: 115.3375, third.amfi_code: 10.0}
    _run(db, monkeypatch, navs, navs)

    assert _returns(db, first)
    assert _returns(db, trusts) == _returns(db, third) == {}


@pytest.fixture
def split_fund(seeded_variants, db):
    """A seeded fund with no stored prices of its own in the days used here."""
    variant = next(v for v in seeded_variants if v.plan == "direct" and v.option == "growth")
    source = rollup_module.get_or_create_data_source(
        db, rollup_module.DATA_SOURCE_NAME, rollup_module.DATA_SOURCE_URL, "amfi"
    )
    window = (NavHistory.scheme_variant_id == variant.id, NavHistory.date >= date(2021, 10, 1))
    kept = [(r.date, r.nav, r.source_id) for r in db.query(NavHistory).filter(*window)]
    db.query(NavHistory).filter(*window).delete(synchronize_session=False)
    db.commit()

    def store(prices: dict[date, float]) -> None:
        db.add_all(
            NavHistory(scheme_variant_id=variant.id, date=d, nav=nav, source_id=source.id)
            for d, nav in prices.items()
        )
        db.commit()

    yield variant, store
    db.rollback()
    db.query(NavHistory).filter(*window).delete(synchronize_session=False)
    db.add_all(
        NavHistory(scheme_variant_id=variant.id, date=d, nav=nav, source_id=source_id)
        for d, nav, source_id in kept
    )
    db.commit()


def test_a_unit_split_does_not_count_as_a_loss(split_fund, db, monkeypatch):
    """UTI Liquid Fund, June 2026: one unit became ten, and the list said the
    fund had lost half its value every year."""
    variant, store = split_fund
    split_day = date(2026, 6, 20)
    store({split_day - timedelta(days=1): 4589.1243, split_day: 458.9915})
    monkeypatch.setattr(
        rollup_module,
        "_fetch_with_fallback",
        lambda d: (d, {variant.amfi_code: 470.0 if d == TODAY else 465.0 if d >= split_day else 3850.0}),
    )
    run_period_return_rollup(db, today=TODAY)

    found = _returns(db, variant)
    assert found["1m"] == pytest.approx((470 / 465 - 1) * 100, abs=0.001)  # after the split: untouched
    assert found["3y"] == pytest.approx((4700 / 3850 - 1) * 100, abs=0.001)

    # The fund page works from the same corrected prices, while a statement of
    # units held keeps the published ones.
    before = str(split_day - timedelta(days=1))
    assert get_nav_series(db, variant.id)[before] == pytest.approx(458.91243)
    assert get_published_nav_series(db, variant.id)[before] == pytest.approx(4589.1243)


def test_an_unexplained_jump_shows_no_figure(split_fund, db, monkeypatch):
    variant, _ = split_fund
    navs = {variant.amfi_code: 100.0}
    _run(db, monkeypatch, navs, navs)
    assert "3y" in _returns(db, variant)

    # No stored prices to explain the fall, so the old rows have to go too.
    result = _run(db, monkeypatch, navs, {variant.amfi_code: 1000.0})

    assert _returns(db, variant) == {}
    assert result.returns_computed == 0
