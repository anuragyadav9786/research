"""Bridges the overlap/correlation analytics engine to the Phase 8 API
response shape — same pattern as the other *_intelligence_service modules:
this decides presentation, analytics/ stays pure.
"""
from __future__ import annotations

import re

from app.repositories.portfolio_repository import HoldingRow
from analytics.concentration import group_weights
from analytics.correlation import return_correlation
from analytics.overlap import overlap_counts, overlap_label, weighted_overlap_pct

UNCLASSIFIED_LABEL = "unclassified"


# Futures, options and swaps are disclosed as instrument type "other", which
# also covers real holdings such as gold bars, so they are told apart by name.
_CONTRACT_NAME = re.compile(r"\b(futures?|options?|swaps?)\b", re.IGNORECASE)


def _is_investment(holding: HoldingRow) -> bool:
    if holding.weight_pct <= 0 or holding.instrument_type == "cash_equivalent":
        return False
    return not (holding.instrument_type == "other" and _CONTRACT_NAME.search(holding.security_name))


def investment_weights(holdings: list[HoldingRow]) -> dict[int, float]:
    """Weight per security for comparing two funds. Spare cash and hedging
    contracts are left out: two funds that both keep some cash are not alike
    because of it. Keyed by security id, as different securities can share a
    name (several bonds of one company)."""
    weights: dict[int, float] = {}
    for h in holdings:
        if _is_investment(h):
            weights[h.security_id] = weights.get(h.security_id, 0.0) + h.weight_pct
    return weights


def _sector_weights(holdings: list[HoldingRow]) -> dict[str, float]:
    return group_weights([(h.sector_name or UNCLASSIFIED_LABEL, h.weight_pct) for h in holdings])


def compute_overlap(
    holdings_a: list[HoldingRow],
    holdings_b: list[HoldingRow],
    returns_a,
    returns_b,
) -> dict:
    if not holdings_a or not holdings_b:
        return {
            "available": False,
            "reason": "no_holdings_data",
            "common_securities_count": 0,
            "only_in_a_count": 0,
            "only_in_b_count": 0,
            "weighted_overlap_pct": None,
            "sector_overlap_pct": None,
            "overlap_label": None,
            "return_correlation": None,
            "common_holdings": [],
            "sector_detail": [],
        }

    weights_a = investment_weights(holdings_a)
    weights_b = investment_weights(holdings_b)
    names = {h.security_id: h.security_name for h in holdings_a}
    sector_a = _sector_weights(holdings_a)
    sector_b = _sector_weights(holdings_b)

    counts = overlap_counts(weights_a, weights_b)
    weighted_overlap = weighted_overlap_pct(weights_a, weights_b)
    sector_overlap = weighted_overlap_pct(sector_a, sector_b)

    common_holdings = [
        {
            "security_name": names[security_id],
            "weight_a": round(weights_a[security_id], 4),
            "weight_b": round(weights_b[security_id], 4),
            "min_weight": round(min(weights_a[security_id], weights_b[security_id]), 4),
        }
        for security_id in (set(weights_a) & set(weights_b))
    ]
    common_holdings.sort(key=lambda h: h["min_weight"], reverse=True)

    sector_detail = [
        {
            "sector": sector,
            "weight_a": round(sector_a.get(sector, 0.0), 4),
            "weight_b": round(sector_b.get(sector, 0.0), 4),
            "min_weight": round(min(sector_a.get(sector, 0.0), sector_b.get(sector, 0.0)), 4),
        }
        for sector in (set(sector_a) | set(sector_b))
    ]
    sector_detail.sort(key=lambda s: s["min_weight"], reverse=True)

    correlation = return_correlation(returns_a, returns_b) if returns_a is not None and returns_b is not None else None

    return {
        "available": True,
        "reason": None,
        "common_securities_count": counts["common"],
        "only_in_a_count": counts["only_in_a"],
        "only_in_b_count": counts["only_in_b"],
        "weighted_overlap_pct": round(weighted_overlap, 4),
        "sector_overlap_pct": round(sector_overlap, 4),
        "overlap_label": overlap_label(weighted_overlap),
        "return_correlation": round(correlation, 4) if correlation is not None else None,
        "common_holdings": common_holdings,
        "sector_detail": sector_detail,
    }
