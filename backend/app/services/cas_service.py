"""Matches parsed CAS holdings (data_pipeline/normalization/cas_parser.py)
against this platform's own fund catalog, by ISIN — the same identifier
the CAS itself states, never a fuzzy name match (Regular Plan ISINs are
looked up in AMFI's file, see cas_regular_lookup.py). A holding whose ISIN
can't be found is reported as unmatched, not dropped silently or
substituted with a guess.
"""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.services.cas_portfolio_service import build_cas_overview
from app.services.cas_regular_lookup import resolve_isins
from data_pipeline.normalization.cas_parser import parse_cas_text, statement_end_date


def build_cas_parse_response(db: Session, text: str) -> dict:
    parsed = parse_cas_text(text)
    holdings = parsed.holdings
    as_of_date = statement_end_date(text)

    matched: list[dict] = []
    unmatched: list[dict] = []

    # One lookup shared by both views, so a regular plan is fetched once.
    resolved = resolve_isins(db, {h.isin for h in holdings} | {t.isin for t in parsed.transactions})

    for holding in holdings:
        found = resolved.get(holding.isin)
        if found is None:
            unmatched.append(
                {
                    "scheme_name": holding.scheme_name or holding.isin,
                    "isin": holding.isin,
                    "market_value": holding.market_value,
                    "reason": "isin_not_found",
                }
            )
            continue
        matched.append(
            {
                "fund_id": found.scheme.id,
                "scheme_name": found.scheme.name,
                "isin": holding.isin,
                "plan": found.plan,
                "market_value": holding.market_value,
            }
        )

    matched_market_value = sum(m["market_value"] for m in matched)
    for m in matched:
        m["weight_pct"] = round((m["market_value"] / matched_market_value) * 100, 4) if matched_market_value > 0 else 0.0

    total_market_value = round(sum(h.market_value for h in holdings), 2)

    return {
        "as_of_date": as_of_date,
        "matched_holdings": matched,
        "unmatched_holdings": unmatched,
        "total_market_value": total_market_value,
        "matched_market_value": round(matched_market_value, 2),
        "overview": build_cas_overview(db, parsed.transactions, resolved),
    }
