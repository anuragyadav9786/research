"""Finds the fund behind each ISIN on an uploaded statement, with its NAVs.

The catalogue holds Direct Plan, Growth option funds only. A statement may
still hold a Regular Plan, so that plan's NAV history is fetched when the
statement is read, used for that one response, and never written to the
database. IDCW options are not priced: their NAV leaves out payouts, so
returns worked out from it would be wrong.

Only the public AMFI scheme code is sent out (to mfapi.in), never anything
from the statement. Any failure leaves that holding unmatched rather than
failing the upload.
"""
from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

import pandas as pd
from sqlalchemy.orm import Session

from app.models.reference import AMC, FundFamily, Scheme, SchemeVariant
from app.repositories import fund_repository
from data_pipeline.normalization.scheme_identity import parse_option, parse_plan
from data_pipeline.orchestration.lazy_nav_backfill import ensure_nav_history
from data_pipeline.sources.amfi.client import NavFetchError, fetch_navall
from data_pipeline.sources.amfi.parser import RawNavRecord, parse_navall
from data_pipeline.sources.mfapi.client import MfApiFetchError, fetch_scheme_history
from data_pipeline.sources.mfapi.parser import parse_mfapi_history

logger = logging.getLogger(__name__)

# Shorter than the pipeline's timeouts: a person is waiting on this request.
_TIMEOUT_SECONDS = 15.0
_MAX_PARALLEL_FETCHES = 5


@dataclass
class ResolvedHolding:
    scheme: Scheme
    plan: str  # "direct" or "regular"
    nav: pd.Series  # date-indexed, same shape as fund_repository.get_published_nav_series
    price_unavailable: bool = False  # fund identified, but its NAVs could not be fetched


def resolve_isins(db: Session, isins: set[str]) -> dict[str, ResolvedHolding]:
    if not isins:
        return {}

    rows = (
        db.query(SchemeVariant, Scheme)
        .join(Scheme, SchemeVariant.scheme_id == Scheme.id)
        .filter(SchemeVariant.isin.in_(isins), SchemeVariant.plan == "direct", SchemeVariant.option == "growth")
        .all()
    )
    resolved = {}
    for variant, scheme in rows:
        ensure_nav_history(db, variant)  # first request for a fund loads and keeps its history
        resolved[variant.isin] = ResolvedHolding(scheme, "direct", fund_repository.get_published_nav_series(db, variant.id))

    missing = isins - resolved.keys()
    if missing:
        resolved.update(_resolve_regular_plans(db, missing))
    return resolved


def _resolve_regular_plans(db: Session, isins: set[str]) -> dict[str, ResolvedHolding]:
    db.commit()  # no database connection held while downloading from AMFI
    try:
        records = parse_navall(fetch_navall(timeout=_TIMEOUT_SECONDS))
    except NavFetchError as exc:
        logger.warning("Regular plan lookup skipped, AMFI file unavailable: %s", exc)
        return {}

    found: list[tuple[str, RawNavRecord, Scheme]] = []
    for rec in records:
        isin = rec.isin_growth
        if isin not in isins or parse_plan(rec.plan_raw) != "regular" or parse_option(rec.option_raw) != "growth":
            continue
        # Same AMC name + scheme name identity that onboarding uses.
        scheme = (
            db.query(Scheme)
            .join(FundFamily, Scheme.fund_family_id == FundFamily.id)
            .join(AMC, FundFamily.amc_id == AMC.id)
            .filter(AMC.name == rec.amc_name, Scheme.name == rec.scheme_name.strip(), fund_repository.HAS_DIRECT_GROWTH)
            .first()
        )
        if scheme is not None:
            found.append((isin, rec, scheme))

    if not found:
        return {}
    db.commit()  # nor while fetching the price histories
    with ThreadPoolExecutor(max_workers=_MAX_PARALLEL_FETCHES) as pool:
        histories = list(pool.map(_fetch_nav_series, [rec.scheme_code for _, rec, _ in found]))

    return {
        isin: ResolvedHolding(scheme, "regular", nav, price_unavailable=nav.empty)
        for (isin, _, scheme), nav in zip(found, histories)
    }


def _fetch_nav_series(scheme_code: str) -> pd.Series:
    try:
        points = parse_mfapi_history(fetch_scheme_history(scheme_code, timeout=_TIMEOUT_SECONDS)).points
    except MfApiFetchError as exc:
        logger.warning("Regular plan NAV history unavailable for scheme %s: %s", scheme_code, exc)
        return pd.Series(dtype=float)
    if not points:
        return pd.Series(dtype=float)
    series = pd.Series(dict(points))
    series.index = pd.to_datetime(series.index)
    return series.sort_index()
