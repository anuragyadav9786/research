from app.services.stress_test_service import is_hedged, run_stress_test


def _by_id(**kwargs):
    results = run_stress_test(0.1, {"Information Technology": 20.0}, {"mid_cap": 30.0}, **kwargs)
    return {r["scenario_id"]: r for r in results}


def test_midcap_fall_uses_the_midcap_share():
    assert _by_id()["midcap_down_40"]["estimated_impact_pct"] == -12.0


def test_hedged_fund_gets_no_figure_from_its_share_exposure_alone():
    results = _by_id(hedged=True)
    for scenario in ("midcap_down_40", "it_sector_down_30"):
        assert results[scenario]["available"] is False
        assert results[scenario]["estimated_impact_pct"] is None
    assert results["broad_market_down_25"]["available"] is True


def test_hedged_categories():
    assert is_hedged("Hybrid Scheme - Arbitrage Fund")
    assert is_hedged("Hybrid Schemes - Equity Savings Fund")
    assert not is_hedged("Equity Scheme - Mid Cap Fund")
    assert not is_hedged(None)
