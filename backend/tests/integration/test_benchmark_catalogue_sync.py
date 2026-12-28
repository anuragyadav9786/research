"""Integration tests for the AMFI-driven benchmark catalogue sync, against
the real local Postgres database with Phase 2 seed data loaded (see
seed_sample_data.py — "Northbridge Bluechip Equity Fund" etc.). The
network fetch (fetch_subcategories / fetch_scheme_performance) is
monkeypatched — confirmed working against the real live AMFI gateway
earlier this session, not re-exercised on every test run.
"""
from datetime import date

import pytest
from fastapi.testclient import TestClient

import data_pipeline.orchestration.benchmark_catalogue_sync as sync_module
from app.core.config import get_settings
from app.core.database import SessionLocal
from app.main import app
from app.models.reference import Benchmark, Scheme, SchemeBenchmarkReturns
from data_pipeline.orchestration.benchmark_catalogue_sync import (
    _benchmark_type_for,
    _normalize,
    _provider_for,
    run_benchmark_catalogue_sync,
)
from data_pipeline.sources.amfi import fund_performance
from data_pipeline.sources.amfi.fund_performance import SchemePerformanceRow, SubCategory

BLUECHIP_SCHEME_NAME = "Northbridge Bluechip Equity Fund"
FLEXICAP_SCHEME_NAME = "Northbridge Flexi Cap Fund"
TEST_BENCHMARK_NAME = "Nifty 100 TRI (Catalogue Sync Test)"


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.close()


@pytest.fixture
def restore_scheme_state(db):
    schemes = db.query(Scheme).filter(Scheme.name.in_([BLUECHIP_SCHEME_NAME, FLEXICAP_SCHEME_NAME])).all()
    original = {s.id: s.benchmark_id for s in schemes}
    yield
    # Restore the FK reference FIRST -- only once nothing points at a test
    # benchmark row can it be deleted without violating schemes_benchmark_id_fkey.
    for scheme_id, benchmark_id in original.items():
        db.get(Scheme, scheme_id).benchmark_id = benchmark_id
    db.commit()
    db.query(Benchmark).filter(Benchmark.name.ilike("%Catalogue Sync Test%")).delete(synchronize_session=False)
    db.commit()


def test_provider_and_type_inference():
    assert _provider_for("Nifty 100 TRI") == "NSE"
    assert _provider_for("NIFTY MIDCAP 150 TRI") == "NSE"
    assert _provider_for("BSE 100 TRI") == "BSE"
    assert _provider_for("S&P BSE 500 TRI") == "BSE"
    assert _provider_for("Some Unknown Index") is None

    assert _benchmark_type_for("Nifty 100 TRI") == "TRI"
    assert _benchmark_type_for("Nifty 100") == "PRICE"


def test_normalize_collapses_case_and_whitespace():
    assert _normalize("  Northbridge   Bluechip Equity Fund ") == _normalize("northbridge bluechip equity fund")


def test_sync_matches_real_scheme_creates_benchmark_and_sets_benchmark_id(db, restore_scheme_state, monkeypatch):
    monkeypatch.setattr(
        sync_module, "fetch_subcategories", lambda investment_type: [SubCategory(id=1, name="Large Cap")] if investment_type == 1 else []
    )
    monkeypatch.setattr(
        sync_module,
        "fetch_scheme_performance",
        lambda investment_type, sub_category_id, report_date: [
            SchemePerformanceRow(scheme_name=BLUECHIP_SCHEME_NAME, benchmark=TEST_BENCHMARK_NAME),
            SchemePerformanceRow(scheme_name="A Totally Unknown Fund Not In Our DB", benchmark="Nifty 500 TRI"),
        ],
    )

    result = run_benchmark_catalogue_sync(db, report_date=date(2026, 10, 19))

    assert result.schemes_seen == 2
    assert result.schemes_matched == 1
    assert "A Totally Unknown Fund Not In Our DB" in result.schemes_unmatched
    assert result.benchmarks_created == 1
    assert result.distinct_benchmarks_assigned == {TEST_BENCHMARK_NAME: "NSE"}

    scheme = db.query(Scheme).filter(Scheme.name == BLUECHIP_SCHEME_NAME).first()
    db.refresh(scheme)
    assert scheme.benchmark_id is not None
    benchmark = db.get(Benchmark, scheme.benchmark_id)
    assert benchmark.name == TEST_BENCHMARK_NAME
    assert benchmark.provider == "NSE"
    assert benchmark.benchmark_type == "TRI"


def test_sync_is_idempotent_no_duplicate_benchmark_rows(db, restore_scheme_state, monkeypatch):
    monkeypatch.setattr(
        sync_module, "fetch_subcategories", lambda investment_type: [SubCategory(id=1, name="Large Cap")] if investment_type == 1 else []
    )
    monkeypatch.setattr(
        sync_module,
        "fetch_scheme_performance",
        lambda investment_type, sub_category_id, report_date: [
            SchemePerformanceRow(scheme_name=BLUECHIP_SCHEME_NAME, benchmark=TEST_BENCHMARK_NAME),
        ],
    )

    run_benchmark_catalogue_sync(db, report_date=date(2026, 10, 19))
    run_benchmark_catalogue_sync(db, report_date=date(2026, 10, 20))  # re-run, same benchmark name

    count = db.query(Benchmark).filter(Benchmark.name == TEST_BENCHMARK_NAME).count()
    assert count == 1


def test_sync_stores_a_bse_benchmark_exactly_as_disclosed(db, restore_scheme_state, monkeypatch):
    name = "BSE 100 TRI (Catalogue Sync Test)"
    monkeypatch.setattr(
        sync_module, "fetch_subcategories", lambda investment_type: [SubCategory(id=1, name="Large Cap")] if investment_type == 1 else []
    )
    monkeypatch.setattr(
        sync_module,
        "fetch_scheme_performance",
        lambda investment_type, sub_category_id, report_date: [
            SchemePerformanceRow(scheme_name=BLUECHIP_SCHEME_NAME, benchmark=name),
        ],
    )

    result = run_benchmark_catalogue_sync(db, report_date=date(2026, 10, 19))

    assert result.distinct_benchmarks_assigned == {name: "BSE"}
    scheme = db.query(Scheme).filter(Scheme.name == BLUECHIP_SCHEME_NAME).first()
    db.refresh(scheme)
    assert scheme.benchmark.name == name
    assert scheme.benchmark.benchmark_type == "TRI"


def test_sync_falls_back_to_an_earlier_report_date_when_todays_has_no_data(db, restore_scheme_state, monkeypatch):
    """Real behavior confirmed via a live probe this session: AMFI's
    fund-performance report for a given date isn't published immediately
    (SUCCESS with an empty `data` list, not an error) -- a ~2 day lag was
    observed live. The sync must step back to the most recent date that
    actually has data, the same way period_return_rollup.py already does
    for its own AMFI endpoint, rather than reporting schemes_seen=0."""
    today = date(2026, 10, 21)
    data_date = date(2026, 10, 19)  # the only date with real data in this test

    monkeypatch.setattr(
        sync_module, "fetch_subcategories", lambda investment_type: [SubCategory(id=1, name="Large Cap")] if investment_type == 1 else []
    )

    def _fake_fetch(investment_type, sub_category_id, report_date):
        if report_date == data_date.strftime("%d-%b-%Y"):
            return [SchemePerformanceRow(scheme_name=BLUECHIP_SCHEME_NAME, benchmark=TEST_BENCHMARK_NAME)]
        return []

    monkeypatch.setattr(sync_module, "fetch_scheme_performance", _fake_fetch)

    result = run_benchmark_catalogue_sync(db, report_date=today)

    assert result.report_date_used == data_date
    assert result.schemes_seen == 1
    assert result.schemes_matched == 1


def test_sync_reports_no_data_when_fallback_window_is_exhausted(db, restore_scheme_state, monkeypatch):
    monkeypatch.setattr(
        sync_module, "fetch_subcategories", lambda investment_type: [SubCategory(id=1, name="Large Cap")] if investment_type == 1 else []
    )
    monkeypatch.setattr(sync_module, "fetch_scheme_performance", lambda investment_type, sub_category_id, report_date: [])

    result = run_benchmark_catalogue_sync(db, report_date=date(2026, 10, 21))

    assert result.report_date_used is None
    assert result.schemes_seen == 0
    assert any("No AMFI fund-performance report had data" in reason for reason in result.fetch_errors)


def test_sync_handles_a_long_custom_blended_index_benchmark_name(db, restore_scheme_state, monkeypatch):
    """Real production bug: an AMC can disclose a long custom blended-index
    description instead of a short index name (confirmed via a real
    production row this session) -- must not crash inserting it into
    Benchmark.symbol, which has to accommodate the same length as `name`."""
    long_benchmark_name = (
        "35% BSE Oil & Gas Index +30% BSE Metal Index + 35% MSCI World Energy 30% Buffer 10/40 Net Total Return"
        " (Catalogue Sync Test)"
    )
    assert len(long_benchmark_name) > 100

    monkeypatch.setattr(
        sync_module, "fetch_subcategories", lambda investment_type: [SubCategory(id=1, name="Sectoral/Thematic")] if investment_type == 1 else []
    )
    monkeypatch.setattr(
        sync_module,
        "fetch_scheme_performance",
        lambda investment_type, sub_category_id, report_date: [
            SchemePerformanceRow(scheme_name=BLUECHIP_SCHEME_NAME, benchmark=long_benchmark_name),
        ],
    )

    result = run_benchmark_catalogue_sync(db, report_date=date(2026, 10, 19))

    assert result.schemes_matched == 1
    scheme = db.query(Scheme).filter(Scheme.name == BLUECHIP_SCHEME_NAME).first()
    db.refresh(scheme)
    benchmark = db.get(Benchmark, scheme.benchmark_id)
    assert benchmark.name == long_benchmark_name
    assert benchmark.symbol == long_benchmark_name


def test_sync_reassigns_benchmark_if_amfi_disclosed_one_changes(db, restore_scheme_state, monkeypatch):
    """A scheme's real-world benchmark can change (a genuine
    re-benchmarking event) -- the sync should follow AMFI's current
    disclosure, not keep whatever was assigned on a previous run."""
    monkeypatch.setattr(
        sync_module, "fetch_subcategories", lambda investment_type: [SubCategory(id=1, name="Large Cap")] if investment_type == 1 else []
    )
    monkeypatch.setattr(
        sync_module,
        "fetch_scheme_performance",
        lambda investment_type, sub_category_id, report_date: [
            SchemePerformanceRow(scheme_name=BLUECHIP_SCHEME_NAME, benchmark=TEST_BENCHMARK_NAME),
        ],
    )
    run_benchmark_catalogue_sync(db, report_date=date(2026, 10, 19))
    scheme = db.query(Scheme).filter(Scheme.name == BLUECHIP_SCHEME_NAME).first()
    first_benchmark_id = scheme.benchmark_id

    new_benchmark_name = "Nifty 50 TRI (Catalogue Sync Test Reassignment)"
    monkeypatch.setattr(
        sync_module,
        "fetch_scheme_performance",
        lambda investment_type, sub_category_id, report_date: [
            SchemePerformanceRow(scheme_name=BLUECHIP_SCHEME_NAME, benchmark=new_benchmark_name),
        ],
    )
    run_benchmark_catalogue_sync(db, report_date=date(2026, 10, 21))
    db.refresh(scheme)
    assert scheme.benchmark_id != first_benchmark_id
    assert db.get(Benchmark, scheme.benchmark_id).name == new_benchmark_name


def test_total_return_index_spelling_is_typed_as_tri():
    assert _benchmark_type_for("NIFTY 500 Multicap 50:25:25 Total Return Index") == "TRI"
    assert _benchmark_type_for("Nifty Conglomerate 50 Index") == "PRICE"


def test_match_key_tolerates_spelling_differences_only():
    key = sync_module._match_key
    assert key("UTI - Flexi Cap Fund.") == key("UTI Flexi Cap Fund")
    assert key("HDFC Multi Cap Fund") == key("HDFC Multicap Fund")
    assert key("Union ELSS Tax Saver Fund (Formerly Union Tax Saver (ELSS) Fund") == key("Union ELSS Tax Saver Fund")
    assert key("Tata Banking & Financial Services Fund") == key("Tata Banking and Financial Services Fund")
    assert key("Kotak Midcap Fund") != key("Kotak Multicap Fund")


def test_match_key_shared_by_two_schemes_is_not_used():
    schemes = [Scheme(name="Alpha Multi Cap Fund"), Scheme(name="Alpha Multicap Fund"), Scheme(name="Beta Fund")]

    assert list(sync_module._unique_by_match_key(schemes)) == ["betafund"]


def test_sync_reads_every_fund_type_and_one_failing_type_does_not_stop_the_rest(db, restore_scheme_state, monkeypatch):
    def _subcategories(investment_type):
        if investment_type == 1:
            raise sync_module.FundPerformanceFetchError("equity list down")
        return [SubCategory(id=investment_type, name="Any")]

    asked: list[int] = []

    def _performance(investment_type, sub_category_id, report_date):
        asked.append(investment_type)
        return [SchemePerformanceRow(scheme_name=BLUECHIP_SCHEME_NAME, benchmark=TEST_BENCHMARK_NAME)]

    monkeypatch.setattr(sync_module, "fetch_subcategories", _subcategories)
    monkeypatch.setattr(sync_module, "fetch_scheme_performance", _performance)

    result = run_benchmark_catalogue_sync(db, report_date=date(2026, 10, 19))

    assert set(asked) == {2, 3, 4, 5}
    assert result.subcategories_processed == 4
    assert any("Equity" in error for error in result.fetch_errors)


def _one_large_cap(monkeypatch, rows):
    monkeypatch.setattr(
        sync_module, "fetch_subcategories",
        lambda investment_type: [SubCategory(id=1, name="Large Cap")] if investment_type == 1 else [],
    )
    monkeypatch.setattr(sync_module, "fetch_scheme_performance", lambda *args: rows)


def test_alias_matches_amfis_different_spelling(db, restore_scheme_state, monkeypatch):
    monkeypatch.setattr(sync_module, "AMFI_NAME_ALIASES", {BLUECHIP_SCHEME_NAME: "Northbridge Blue Chip Eqty"})
    _one_large_cap(monkeypatch, [SchemePerformanceRow(scheme_name="Northbridge Blue Chip Eqty", benchmark=TEST_BENCHMARK_NAME)])

    result = run_benchmark_catalogue_sync(db, report_date=date(2026, 10, 19))

    assert result.schemes_matched == 1


def test_documented_benchmark_fills_only_a_scheme_without_one(db, restore_scheme_state, monkeypatch):
    bluechip = db.query(Scheme).filter(Scheme.name == BLUECHIP_SCHEME_NAME).one()
    flexicap = db.query(Scheme).filter(Scheme.name == FLEXICAP_SCHEME_NAME).one()
    bluechip.benchmark_id = None
    db.commit()
    kept = flexicap.benchmark_id
    assert kept is not None
    monkeypatch.setattr(sync_module, "DOCUMENTED_BENCHMARKS", {
        BLUECHIP_SCHEME_NAME: ("Documented Catalogue Sync Test TRI", "https://example.com"),
        FLEXICAP_SCHEME_NAME: ("Other Catalogue Sync Test TRI", "https://example.com"),
    })
    monkeypatch.setattr(sync_module, "NAMED_INDEX_BENCHMARKS", {})
    _one_large_cap(monkeypatch, [SchemePerformanceRow(scheme_name="Unknown Fund", benchmark="Nifty 500 TRI")])

    result = run_benchmark_catalogue_sync(db, report_date=date(2026, 10, 19))

    db.refresh(bluechip)
    db.refresh(flexicap)
    assert result.schemes_filled_from_sources == 1
    assert db.get(Benchmark, bluechip.benchmark_id).name == "Documented Catalogue Sync Test TRI"
    assert flexicap.benchmark_id == kept


def test_sync_keeps_amfi_returns_and_the_api_shows_them_only_when_switched_on(db, restore_scheme_state, monkeypatch):
    row = SchemePerformanceRow(
        scheme_name=BLUECHIP_SCHEME_NAME,
        benchmark=TEST_BENCHMARK_NAME,
        nav_date=date(2026, 10, 19),
        direct_returns={1: 5.0, 3: 9.0},
        benchmark_returns={1: 4.0, 5: 8.0},
    )
    _one_large_cap(monkeypatch, [row])
    run_benchmark_catalogue_sync(db, report_date=date(2026, 10, 19))
    scheme = db.query(Scheme).filter(Scheme.name == BLUECHIP_SCHEME_NAME).one()
    url = f"/api/funds/{scheme.id}"
    client = TestClient(app)

    try:
        assert client.get(url).json()["amfi_returns"] is None

        monkeypatch.setattr(get_settings(), "show_amfi_benchmark_returns", True)
        shown = client.get(url).json()["amfi_returns"]
        # Only periods with both figures.
        assert shown["periods"] == [{"years": 1, "fund_pct": 5.0, "benchmark_pct": 4.0}]
        assert shown["as_of_date"] == "2026-10-19"
    finally:
        db.delete(db.get(SchemeBenchmarkReturns, scheme.id))
        db.commit()


def test_amfi_row_parsing_keeps_only_real_figures(monkeypatch):
    raw = {"schemeName": "X Fund", "benchmark": "Nifty 50 TRI", "navDate": "23-Dec-2026",
           "return1YearDirect": 1.5, "return1YearBenchmark": -0.3, "return3YearDirect": None}
    monkeypatch.setattr(fund_performance, "_post", lambda *args: [raw])

    [row] = fund_performance.fetch_scheme_performance(1, 1, "23-Dec-2026")

    assert row.nav_date == date(2026, 12, 23)
    assert row.direct_returns == {1: 1.5}
    assert row.benchmark_returns == {1: -0.3}
