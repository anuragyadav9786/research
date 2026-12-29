"""Keeps each scheme's latest yearly fee (expense ratio) from AMFI's own
disclosure (data_pipeline/sources/amfi/expense_ratios.py).

Schemes are matched the way benchmark_catalogue_sync.py matches them: by
name, ignoring spelling differences, and never to the closest name. A name
that fits two schemes on either side is left out.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, timedelta

from sqlalchemy.orm import Session

from app.models.reference import Scheme, SchemeExpenseRatio
from data_pipeline.normalization.benchmark_sources import AMFI_NAME_ALIASES
from data_pipeline.orchestration.benchmark_catalogue_sync import _match_key, _normalize, _unique_by_match_key
from data_pipeline.sources.amfi.expense_ratios import ExpenseRatioFetchError, Fees, SchemeFees, fetch_latest_fees


@dataclass
class ExpenseRatioSyncResult:
    schemes_seen: int = 0
    saved: int = 0
    # AMFI's names that fit no scheme here, or more than one.
    unmatched: list[str] = field(default_factory=list)
    fetch_errors: list[str] = field(default_factory=list)


def _fetch(today: date, result: ExpenseRatioSyncResult) -> list[SchemeFees]:
    """This month's file, or last month's while this month's is empty."""
    this_month = today.replace(day=1)
    for month in (this_month, (this_month - timedelta(days=1)).replace(day=1)):
        try:
            if fees := fetch_latest_fees(month):
                return fees
        except ExpenseRatioFetchError as exc:
            result.fetch_errors.append(str(exc))
    return []


def _save(db: Session, scheme: Scheme, found: SchemeFees) -> bool:
    stored = db.get(SchemeExpenseRatio, scheme.id)
    if stored is not None and stored.as_of_date > found.as_of_date:
        return False
    if found.direct is None:
        # AMFI no longer reports a fee: an old one must not stay on show.
        if stored is not None:
            db.delete(stored)
        return False
    if stored is None:
        stored = SchemeExpenseRatio(scheme_id=scheme.id)
        db.add(stored)
    stored.as_of_date = found.as_of_date
    for plan, fees in (("direct", found.direct), ("regular", found.regular)):
        for part in Fees.__dataclass_fields__:
            setattr(stored, f"{plan}_{part}", getattr(fees, part) if fees else None)
    return True


def run_expense_ratio_sync(db: Session, today: date | None = None) -> ExpenseRatioSyncResult:
    result = ExpenseRatioSyncResult()
    fees = _fetch(today or date.today(), result)

    found_by_key: dict[str, list[SchemeFees]] = defaultdict(list)
    for found in fees:
        found_by_key[_match_key(found.scheme_name)].append(found)

    all_schemes = db.query(Scheme).all()
    schemes = _unique_by_match_key(all_schemes)
    by_name = {_normalize(s.name): s for s in all_schemes}
    for our_name, amfi_name in AMFI_NAME_ALIASES.items():
        scheme = by_name.get(_normalize(our_name))
        # The aliases were made for another AMFI report. Where this file has
        # the scheme's own name, that is the one to use.
        if scheme and _match_key(our_name) not in found_by_key:
            schemes.setdefault(_match_key(amfi_name), scheme)

    for key, found in found_by_key.items():
        if key not in schemes or len(found) > 1:
            result.unmatched.extend(f.scheme_name for f in found)
        elif _save(db, schemes[key], found[0]):
            result.saved += 1
    result.schemes_seen = len(fees)
    db.commit()
    return result
