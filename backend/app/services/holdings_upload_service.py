"""Checks an uploaded monthly portfolio file, and stores it once approved.

Nothing is kept between the two steps: saving reads the same files again
and goes ahead only if they give exactly what was approved, as identified
by the fingerprint the check returned.
"""
from __future__ import annotations

import hashlib
import logging
from dataclasses import dataclass, replace
from datetime import date

from sqlalchemy.orm import Session

from app.models.reference import AMC, FundFamily, Scheme
from app.models.timeseries import PortfolioSnapshot
from app.repositories.fund_repository import HAS_DIRECT_GROWTH
from data_pipeline.normalization.common_disclosure_parser import DisclosureFileError, parse_disclosure_file
from data_pipeline.normalization.disclosure_matching import DisclosureMatch, match_disclosures
from data_pipeline.orchestration.disclosure_ingestion_common import IngestionResult, ingest_amc_disclosure

logger = logging.getLogger(__name__)


class HoldingsChangedError(ValueError):
    """The files or the platform's funds are not what was approved."""


@dataclass
class HoldingsCheck:
    match: DisclosureMatch
    scheme_names: dict[int, str]
    unreadable_files: list[tuple[str, str]]
    fingerprint: str


def check_files(db: Session, amc: AMC, as_of_date: date, files: list[tuple[str, bytes]]) -> HoldingsCheck:
    disclosures = []
    unreadable = []
    for file_name, content in files:
        try:
            disclosures.extend(parse_disclosure_file(content).disclosures)
        except DisclosureFileError as exc:
            unreadable.append((file_name, str(exc)))
        except Exception:  # a damaged workbook can fail anywhere inside the Excel libraries
            logger.exception("Could not read uploaded holdings file %r", file_name)
            unreadable.append((file_name, "the file is damaged or in an unexpected format"))

    scheme_names = {
        scheme_id: name
        for scheme_id, name in db.query(Scheme.id, Scheme.name)
        .join(FundFamily, Scheme.fund_family_id == FundFamily.id)
        .filter(FundFamily.amc_id == amc.id, HAS_DIRECT_GROWTH)
        .order_by(Scheme.name, Scheme.id)
    }
    match = match_disclosures(disclosures, scheme_names, as_of_date)
    match.ready.sort(key=lambda item: item[0])
    fingerprint = hashlib.sha256(repr((amc.id, as_of_date, match.ready)).encode()).hexdigest()
    return HoldingsCheck(match, scheme_names, unreadable, fingerprint)


def already_saved(db: Session, scheme_ids: list[int], as_of_date: date) -> set[int]:
    return {
        scheme_id
        for (scheme_id,) in db.query(PortfolioSnapshot.scheme_id).filter(
            PortfolioSnapshot.scheme_id.in_(scheme_ids), PortfolioSnapshot.as_of_date == as_of_date
        )
    }


def save_files(
    db: Session, amc: AMC, as_of_date: date, files: list[tuple[str, bytes]], approved_fingerprint: str
) -> IngestionResult:
    check = check_files(db, amc, as_of_date, files)
    if not check.match.ready or check.fingerprint != approved_fingerprint:
        raise HoldingsChangedError("These files are not the ones that were checked. Please check them again.")
    return ingest_amc_disclosure(
        db,
        amc.name,
        data_source_name=f"{amc.name} monthly portfolio",
        data_source_url=None,  # uploaded by hand: the address it came from is not known
        schemes=[replace(scheme, short_code=str(scheme_id)) for scheme_id, scheme in check.match.ready],
        scheme_resolver=lambda session, _amc_name, scheme_id: session.get(Scheme, int(scheme_id)),
    )
