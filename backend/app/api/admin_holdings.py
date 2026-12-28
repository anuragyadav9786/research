"""Private API behind the holdings upload page: check a fund house's
monthly portfolio files, then save them. Every endpoint needs the admin
password (app/core/admin_auth.py)."""
from __future__ import annotations

import calendar
import re
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile

from app.core.admin_auth import require_admin
from app.core.database import get_db
from app.models.reference import AMC, FundFamily, Scheme
from app.repositories.fund_repository import HAS_DIRECT_GROWTH
from app.schemas.admin_holdings import FundHouse, HoldingsCheckResponse, HoldingsSaveResponse
from app.services import holdings_upload_service

router = APIRouter(prefix="/api/admin/holdings", tags=["admin"], dependencies=[Depends(require_admin)])

MAX_UPLOAD_BYTES = 60 * 1024 * 1024  # HDFC's 111 files together are about 20 MB
MAX_FILES = 300


@router.get("/fund-houses", response_model=list[FundHouse])
def list_fund_houses(db: Session = Depends(get_db)) -> list[dict]:
    rows = (
        db.query(AMC.id, AMC.name, func.count(Scheme.id))
        .join(FundFamily, FundFamily.amc_id == AMC.id)
        .join(Scheme, Scheme.fund_family_id == FundFamily.id)
        .filter(HAS_DIRECT_GROWTH)
        .group_by(AMC.id, AMC.name)
        .order_by(AMC.name)
    )
    return [{"id": amc_id, "name": name, "fund_count": count} for amc_id, name, count in rows]


async def _read_upload(request: Request) -> tuple[int, date, list[tuple[str, bytes]], str]:
    """Read by hand rather than declared as File()/Form() parameters: those
    are received in full before the password is looked at."""
    try:
        size = int(request.headers.get("content-length", ""))
    except ValueError:
        raise HTTPException(status_code=411, detail="The upload has no stated size.") from None
    if size > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="These files are too large. The limit is 60 MB in total.")

    async with request.form(max_files=MAX_FILES, max_fields=10) as form:
        amc_id = str(form.get("amc_id", ""))
        month = re.fullmatch(r"(20\d\d)-(0[1-9]|1[0-2])", str(form.get("month", "")))
        uploads = [item for item in form.getlist("files") if isinstance(item, UploadFile)]
        if not amc_id.isdecimal() or month is None or not uploads:
            raise HTTPException(status_code=422, detail="Choose a fund house, a month and at least one file.")
        files = [(upload.filename or "file", await upload.read()) for upload in uploads]
        fingerprint = str(form.get("fingerprint", ""))

    year, month_number = int(month[1]), int(month[2])
    as_of_date = date(year, month_number, calendar.monthrange(year, month_number)[1])
    if as_of_date > date.today():
        raise HTTPException(status_code=422, detail="This month has not ended yet.")
    return int(amc_id), as_of_date, files, fingerprint


def _get_amc(db: Session, amc_id: int) -> AMC:
    amc = db.get(AMC, amc_id)
    if amc is None:
        raise HTTPException(status_code=404, detail="Fund house not found.")
    return amc


def _check(db: Session, amc_id: int, as_of_date: date, files: list[tuple[str, bytes]]) -> dict:
    amc = _get_amc(db, amc_id)
    check = holdings_upload_service.check_files(db, amc, as_of_date, files)
    saved = holdings_upload_service.already_saved(db, [scheme_id for scheme_id, _ in check.match.ready], as_of_date)
    return {
        "fund_house": amc.name,
        "as_of_date": as_of_date,
        "ready": sorted(
            (
                {
                    "scheme_id": scheme_id,
                    "name": check.scheme_names[scheme_id],
                    "holdings_count": len(scheme.holdings),
                    "total_value_rupees": sum(holding.market_value_rupees for holding in scheme.holdings),
                    "replaces_saved": scheme_id in saved,
                }
                for scheme_id, scheme in check.match.ready
            ),
            key=lambda fund: fund["name"].casefold(),
        ),
        "held_back": [{"name": name, "reasons": reasons} for name, reasons in check.match.held_back.items()],
        "missing": check.match.missing,
        "unreadable_files": [{"file_name": name, "reason": reason} for name, reason in check.unreadable_files],
        "fingerprint": check.fingerprint,
    }


def _save(db: Session, amc_id: int, as_of_date: date, files: list[tuple[str, bytes]], fingerprint: str) -> dict:
    amc = _get_amc(db, amc_id)
    fund_house = amc.name
    try:
        result = holdings_upload_service.save_files(db, amc, as_of_date, files, fingerprint)
    except holdings_upload_service.HoldingsChangedError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {
        "fund_house": fund_house,
        "as_of_date": as_of_date,
        "funds_saved": result.schemes_written,
        "holdings_saved": result.holdings_written,
    }


@router.post("/check", response_model=HoldingsCheckResponse)
async def check_holdings(request: Request, db: Session = Depends(get_db)) -> dict:
    """What these files contain and what would be saved. Stores nothing."""
    amc_id, as_of_date, files, _ = await _read_upload(request)
    return await run_in_threadpool(_check, db, amc_id, as_of_date, files)


@router.post("/save", response_model=HoldingsSaveResponse)
async def save_holdings(request: Request, db: Session = Depends(get_db)) -> dict:
    """Stores the funds a check found ready, for the same files. They show
    on the site at once. A fund's earlier copy for that month is replaced."""
    amc_id, as_of_date, files, fingerprint = await _read_upload(request)
    return await run_in_threadpool(_save, db, amc_id, as_of_date, files, fingerprint)
