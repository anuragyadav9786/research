"""One fund's data for the "Build a portfolio" page. The page asks for each
fund on its own, so swapping one fund loads only that one."""
from __future__ import annotations

import pandas as pd
from sqlalchemy.orm import Session

from analytics.fund_mix import month_end_prices, month_start_prices
from app.models.reference import Scheme, SchemeVariant
from app.repositories import fund_repository, portfolio_repository
from app.services.overlap_service import is_investment
from app.services.portfolio_intelligence_service import company_size_label

MOSTLY_PCT = 50


def _by_month(monthly: pd.Series, digits: int) -> dict:
    return {
        "first_month": str(monthly.index[0]) if len(monthly) else None,
        "prices": [round(float(p), digits) for p in monthly],
    }


def _monthly(prices: pd.Series, digits: int) -> dict:
    """First prices for the results, and last prices for each month's change."""
    return {
        **_by_month(month_start_prices(prices), digits),
        "month_ends": _by_month(month_end_prices(prices), digits),
    }


def mix_fund(db: Session, scheme: Scheme, variant: SchemeVariant) -> dict:
    snapshot = portfolio_repository.get_latest_snapshot(db, scheme.id)
    rows = portfolio_repository.get_holdings(db, snapshot.id) if snapshot else []
    rows = [row for row in rows if is_investment(row)]
    in_funds = sum(row.weight_pct for row in rows if row.instrument_type == "mutual_fund_unit")
    return {
        **_monthly(fund_repository.get_nav_series(db, variant.id), 4),
        "id": scheme.id,
        "name": scheme.name,
        "category": scheme.category,
        "history_pending": bool(variant.amfi_code) and variant.nav_history_backfilled_at is None,
        "fee_pct": fund_repository.get_direct_fees(db, [scheme.id]).get(scheme.id, (None, None))[0],
        "holdings_date": snapshot.as_of_date if rows else None,
        "holds_funds": in_funds > MOSTLY_PCT,
        "holdings": [
            {
                "id": row.security_id,
                "name": row.security_name,
                "industry": row.sector_name,
                "size": company_size_label(row),
                "weight_pct": row.weight_pct,
            }
            for row in rows
        ],
    }


def index_months(series: pd.Series) -> dict:
    """An index with its first month set to 100, as its own levels are not ours to show."""
    if series.empty:
        return _monthly(series, 3)
    first = month_start_prices(series)
    return _monthly(series / first.iloc[0] * 100 if len(first) else series, 3)
