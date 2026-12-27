"""Shared fixtures for the backend test suite.

Autouse-disables the Phase 15 lazy NAV backfill (mfapi.in) for every test
by default. Most tests exercise fund endpoints against Phase 2's fictional
sample scheme codes ("SMP..."), which aren't real AMFI codes — without
this, every API test that resolves a variant would attempt (and fail) a
real outbound HTTP call to api.mfapi.in on every run, since
nav_history_backfilled_at starts unset for all seed data. Tests that
specifically exercise the lazy backfill itself
(tests/integration/test_lazy_nav_backfill.py, tests/unit/test_mfapi_*)
monkeypatch the mfapi client/orchestration function directly instead and
don't rely on this fixture.

Also autouse-pins the risk-free rate (FBIL, real and reachable from this
environment — see data_pipeline/orchestration/lazy_risk_free_rate.py) to
the historical placeholder value (7.0%) for every test by default, so the
ordinary suite never depends on a real outbound HTTP call or on whatever
FBIL happens to be quoting today. Patched at `fetch_latest_3m_tbill_rate_pct`
-- the one name every call site's `get_current_risk_free_rate(db)` actually
resolves through, however it was imported — so this single patch point
covers every caller. tests/integration/test_lazy_risk_free_rate.py and
tests/unit/test_fbil_client.py exercise the real fetch-and-cache logic
directly and re-monkeypatch this same name per test, overriding this
default for their own duration.

Also resets `get_current_risk_free_rate`'s short in-process cache before
and after every test — that cache is deliberately module-level (it
exists to collapse multiple calls within one real page load into one),
so without this it would otherwise survive across tests in the same
pytest process, serving a cached value from an earlier test instead of
consulting this fixture's own monkeypatch.
"""
from __future__ import annotations

import pytest

import app.api.funds as funds_module
import app.api.portfolio as portfolio_module
import app.services.cas_regular_lookup as cas_lookup_module
import data_pipeline.orchestration.lazy_risk_free_rate as lazy_risk_free_rate_module
from data_pipeline.orchestration.lazy_nav_backfill import LazyBackfillOutcome


@pytest.fixture(autouse=True)
def _disable_lazy_nav_backfill(monkeypatch):
    for module in (funds_module, portfolio_module, cas_lookup_module):
        monkeypatch.setattr(module, "ensure_nav_history", lambda db, variant: LazyBackfillOutcome(attempted=False))


@pytest.fixture(autouse=True)
def _pin_risk_free_rate(monkeypatch):
    import datetime

    monkeypatch.setattr(
        lazy_risk_free_rate_module, "fetch_latest_3m_tbill_rate_pct", lambda: (datetime.date.today(), 7.0)
    )
    lazy_risk_free_rate_module._reset_in_process_cache_for_tests()
    yield
    lazy_risk_free_rate_module._reset_in_process_cache_for_tests()


@pytest.fixture(autouse=True)
def no_amfi_lookup_for_statements(monkeypatch):
    """Reading a statement must not reach the real AMFI file from a test."""
    from app.services import cas_regular_lookup

    def offline(**_):
        raise cas_regular_lookup.NavFetchError("offline in tests")

    monkeypatch.setattr(cas_regular_lookup, "fetch_navall", offline)

