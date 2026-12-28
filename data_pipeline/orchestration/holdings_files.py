"""Monthly holdings kept as files in this repository, and saved from there.

`data/holdings/<YYYY-MM>/<fund house>.json.gz` holds one fund house's month:
only the funds that were read cleanly and matched to a fund on the site.
A pull request adds such files, and merging it is the approval:
.github/workflows/save-holdings.yml then runs `save` on the added files.

    # Read a fund house's own files and write one of ours. FUNDS.txt lists
    # the site's funds of that fund house, one name per line.
    python -m data_pipeline.orchestration.holdings_files read "SBI Mutual Fund" 2026-11 FUNDS.txt FILE...

    # Store files in the database named by DATABASE_URL.
    python -m data_pipeline.orchestration.holdings_files save data/holdings/2026-11/*.json.gz
"""
from __future__ import annotations

import argparse
import calendar
import gzip
import json
import re
import sys
from collections import Counter
from dataclasses import astuple, fields
from datetime import date
from pathlib import Path

from sqlalchemy.orm import Session

from app.models.reference import AMC
from app.repositories import fund_repository
from data_pipeline.normalization.common_disclosure_parser import parse_disclosure_file
from data_pipeline.normalization.disclosure_matching import DisclosureMatch, match_disclosures
from data_pipeline.normalization.disclosure_types import DisclosureHolding, DisclosureScheme
from data_pipeline.orchestration.disclosure_ingestion_common import IngestionResult, store_matched_holdings

HOLDINGS_DIR = Path(__file__).resolve().parents[2] / "data" / "holdings"
_COLUMNS = [field.name for field in fields(DisclosureHolding)]


class HoldingsFileError(ValueError):
    pass


def month_end(month: str) -> date:
    year, number = map(int, month.split("-"))
    return date(year, number, calendar.monthrange(year, number)[1])


def write_holdings_file(path: Path, amc_name: str, as_of_date: date, funds: dict[str, DisclosureScheme]) -> None:
    """`funds` is keyed by the fund's name on the site, not in the source file."""
    content = {
        "fund_house": amc_name,
        "as_of_date": as_of_date.isoformat(),
        "columns": _COLUMNS,
        "funds": {name: [astuple(holding) for holding in funds[name].holdings] for name in sorted(funds)},
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(content, ensure_ascii=False, separators=(",", ":"))
    path.write_bytes(gzip.compress(text.encode(), mtime=0))


def save_holdings_file(db: Session, path: Path) -> IngestionResult:
    """Stores every fund in the file, or none of them if any fund is not
    exactly one fund of that fund house on the site."""
    content = json.loads(gzip.decompress(path.read_bytes()))
    if content["columns"] != _COLUMNS:
        raise HoldingsFileError(f"{path.name}: written by a different version of this code")
    amc = db.query(AMC).filter(AMC.name == content["fund_house"]).one_or_none()
    if amc is None:
        raise HoldingsFileError(f"{path.name}: no fund house called {content['fund_house']!r}")

    scheme_names = fund_repository.get_scheme_names(db, amc.id)
    copies = Counter(scheme_names.values())
    unknown = [name for name in content["funds"] if copies[name] != 1]
    if unknown:
        raise HoldingsFileError(f"{path.name}: not exactly one fund on the site for {unknown}")

    ids = {name: scheme_id for scheme_id, name in scheme_names.items()}
    as_of_date = date.fromisoformat(content["as_of_date"])
    ready = [
        (ids[name], DisclosureScheme(name, name, as_of_date, [DisclosureHolding(*row) for row in rows]))
        for name, rows in content["funds"].items()
    ]
    return store_matched_holdings(db, amc.name, ready)


def funds_lost_since_last_month(path: Path, names: set[str]) -> list[str]:
    """Funds in the fund house's previous file that this month does not have.
    One or two may have matured or merged; many means the layout changed."""
    earlier = sorted(p for p in path.parent.parent.glob(f"*/{path.name}") if p.parent.name < path.parent.name)
    if not earlier:
        return []
    return sorted(set(json.loads(gzip.decompress(earlier[-1].read_bytes()))["funds"]) - names)


def _read(amc_name: str, month: str, funds_file: Path, files: list[Path]) -> None:
    names = dict(enumerate(line for line in funds_file.read_text().splitlines() if line.strip()))
    disclosures = [parsed for file in files for parsed in parse_disclosure_file(file.read_bytes()).disclosures]
    match: DisclosureMatch = match_disclosures(disclosures, names, month_end(month))
    slug = re.sub(r"[^a-z0-9]+", "-", amc_name.lower()).strip("-")
    path = HOLDINGS_DIR / month / f"{slug}.json.gz"
    write_holdings_file(path, amc_name, month_end(month), {names[i]: scheme for i, scheme in match.ready})
    print(f"{path}: {len(match.ready)} of {len(names)} funds, "
          f"{sum(len(scheme.holdings) for _, scheme in match.ready)} holdings")
    for name, reasons in match.held_back.items():
        print(f"  held back: {name}: {'; '.join(reasons)}")
    for name in match.missing:
        print(f"  not in the files: {name}")
    for name in funds_lost_since_last_month(path, {names[i] for i, _ in match.ready}):
        print(f"  LOST SINCE LAST MONTH: {name}")


def _save(files: list[Path]) -> None:
    from app.core.database import SessionLocal

    with SessionLocal() as db:
        for path in files:
            result = save_holdings_file(db, path)
            print(f"{path.name}: saved {result.schemes_written} funds, {result.holdings_written} holdings")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    read = commands.add_parser("read")
    read.add_argument("fund_house")
    read.add_argument("month")
    read.add_argument("funds_file", type=Path)
    read.add_argument("files", type=Path, nargs="+")
    save = commands.add_parser("save")
    save.add_argument("files", type=Path, nargs="+")
    args = parser.parse_args()
    if args.command == "read":
        _read(args.fund_house, args.month, args.funds_file, args.files)
    else:
        _save(args.files)
    return 0


if __name__ == "__main__":
    sys.exit(main())
