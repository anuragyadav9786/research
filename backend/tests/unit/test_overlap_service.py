import pytest

from app.repositories.portfolio_repository import HoldingRow
from app.services.overlap_service import compute_overlap


def _holding(security_id: int, name: str, weight_pct: float, instrument_type: str | None = "equity") -> HoldingRow:
    return HoldingRow(
        security_id=security_id,
        security_name=name,
        sector_name=None,
        market_cap_category=None,
        instrument_type=instrument_type,
        credit_rating=None,
        ytm_pct=None,
        weight_pct=weight_pct,
    )


def test_cash_and_contracts_do_not_make_funds_alike():
    fund_a = [
        _holding(1, "Bank A Ltd.", 30.0),
        _holding(2, "Triparty Repo", 40.0, "cash_equivalent"),
        _holding(3, "Bank A Ltd. December Future", -30.0, "other"),
        _holding(4, "Interest Rate Swaps Receive Floating", 5.0, "other"),
    ]
    fund_b = [
        _holding(1, "Bank A Ltd.", 10.0),
        _holding(2, "Triparty Repo", 60.0, "cash_equivalent"),
        _holding(3, "Bank A Ltd. December Future", -10.0, "other"),
        _holding(4, "Interest Rate Swaps Receive Floating", 5.0, "other"),
    ]
    result = compute_overlap(fund_a, fund_b, None, None)
    assert result["weighted_overlap_pct"] == pytest.approx(10.0)
    assert [h["security_name"] for h in result["common_holdings"]] == ["Bank A Ltd."]


def test_gold_bars_count_as_an_investment():
    result = compute_overlap([_holding(1, "GOLD BULLION", 98.0, "other")], [_holding(1, "GOLD BULLION", 97.0, "other")], None, None)
    assert result["weighted_overlap_pct"] == pytest.approx(97.0)


def test_two_bonds_with_one_name_are_counted_separately():
    fund_a = [_holding(1, "Power Finance", 6.0, "debt"), _holding(2, "Power Finance", 4.0, "debt")]
    fund_b = [_holding(1, "Power Finance", 5.0, "debt"), _holding(3, "Power Finance", 9.0, "debt")]
    result = compute_overlap(fund_a, fund_b, None, None)
    assert result["weighted_overlap_pct"] == pytest.approx(5.0)
    assert result["common_securities_count"] == 1
