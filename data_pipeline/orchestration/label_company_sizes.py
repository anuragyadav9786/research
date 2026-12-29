"""Labels the companies funds hold as large, mid or small cap, from AMFI's
newest list (data_pipeline/sources/amfi/company_sizes.py).

    python -m data_pipeline.orchestration.label_company_sizes

Run by .github/workflows/label-company-sizes.yml. Safe to repeat. Only the
labels of companies already in the database are stored, not AMFI's list.
"""
from __future__ import annotations

import sys
from collections import Counter
from datetime import date

from sqlalchemy.orm import Session

from app.models.reference import Security
from data_pipeline.sources.amfi.company_sizes import CompanySizeList, fetch_company_sizes

# A list is replaced about six months after its period ends. Well past that,
# the newest one is being missed and the labels would quietly go stale.
MAX_LIST_AGE_DAYS = 230


def label_companies(db: Session, sizes: CompanySizeList) -> Counter:
    """Sets each Indian share's category and commits. A company that is not
    on the list, such as one listed since it was made, gets no label."""
    # A split or a change of face value gives the shares a new ISIN. Its first
    # nine characters, the company and "01" for ordinary shares, stay the same.
    by_company = {isin[:9]: category for isin, category in sizes.category_by_isin.items() if isin[7:9] == "01"}
    counts: Counter = Counter()
    shares = db.query(Security).filter(Security.instrument_type == "equity", Security.isin.like("INE%"))
    for security in shares:
        category = sizes.category_by_isin.get(security.isin) or by_company.get(security.isin[:9])
        if security.market_cap_category != category:
            security.market_cap_category = category
            counts["changed"] += 1
        counts[category or "not on the list"] += 1
    db.commit()
    return counts


def main() -> int:
    from app.core.database import SessionLocal

    sizes = fetch_company_sizes()
    with SessionLocal() as db:
        counts = label_companies(db, sizes)
    print(f"AMFI's list for the six months to {sizes.period_end}: {dict(counts)}")
    if (date.today() - sizes.period_end).days > MAX_LIST_AGE_DAYS:
        print("::error::AMFI's newest list was not found; the labels come from an old one.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
