"""Client for the Excel file behind AMFI's "TER of MF Schemes" page
(https://www.amfiindia.com/ter-of-mf-schemes).

One file holds every fund house's schemes for one month, a row per scheme
per day, with the Regular and the Direct plan's fees in per cent a year.
"""
from __future__ import annotations

import io
from dataclasses import dataclass
from datetime import date, datetime

import httpx
from openpyxl import load_workbook

EXPENSE_RATIO_URL = "https://www.amfiindia.com/api/populate-te-rdata-revised"
DEFAULT_TIMEOUT_SECONDS = 120.0

_PARTS = {
    "base": "Base Expense Ratio (BER) (%)",
    "brokerage": "Brokerage cost (%)",
    "transaction": "Transaction Cost incurred for the purpose of execution of trade (%)",
    "levies": "Statutory Levies (including GST) (%)",
    "total": "Total TER (%)",
}


class ExpenseRatioFetchError(RuntimeError):
    """Raised on a network failure or a file that is not in the known layout."""


@dataclass(frozen=True)
class Fees:
    """Per cent a year. `total` is the sum of the other four."""

    base: float
    brokerage: float
    transaction: float
    levies: float
    total: float


@dataclass(frozen=True)
class SchemeFees:
    scheme_code: str
    scheme_name: str
    as_of_date: date
    # None when AMFI gives no fee, or 0, which its file uses for "not reported".
    direct: Fees | None
    regular: Fees | None


def fetch_latest_fees(month: date, timeout: float = DEFAULT_TIMEOUT_SECONDS) -> list[SchemeFees]:
    """Each scheme's newest row in `month`'s file. Empty when AMFI has
    nothing for that month yet."""
    params = {"MF_ID": "All", "Month": f"{month:%m-%Y}", "strCat": "-1", "strType": "-1", "excel": "true"}
    try:
        response = httpx.get(EXPENSE_RATIO_URL, params=params, timeout=timeout)
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise ExpenseRatioFetchError(f"Could not fetch AMFI's expense ratios for {month:%b %Y}: {exc!r}") from exc
    return parse_latest_fees(response.content)


def parse_latest_fees(content: bytes) -> list[SchemeFees]:
    try:
        rows = load_workbook(io.BytesIO(content), read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True)
        header = [str(cell).strip() if cell is not None else "" for cell in next(rows, ())]
    except Exception as exc:  # openpyxl raises many types for a bad file
        raise ExpenseRatioFetchError(f"AMFI's expense ratio file is not a readable Excel file: {exc!r}") from exc

    try:
        code_at, name_at, date_at = (header.index(c) for c in ("NSDL Scheme Code", "Scheme Name", "TER Date"))
        columns = {
            plan: {part: header.index(f"{plan} Plan - {label}") for part, label in _PARTS.items()}
            for plan in ("Direct", "Regular")
        }
    except ValueError as exc:
        raise ExpenseRatioFetchError(f"AMFI's expense ratio file has changed its columns: {exc}") from exc

    newest: dict[tuple[str, str], tuple] = {}
    for row in rows:
        # The notes under the table have no date.
        if len(row) < len(header) or not isinstance(row[date_at], datetime) or not row[name_at]:
            continue
        key = (str(row[code_at]), str(row[name_at]).strip())
        if key not in newest or row[date_at] > newest[key][date_at]:
            newest[key] = row
    return [
        SchemeFees(
            scheme_code=code,
            scheme_name=name,
            as_of_date=row[date_at].date(),
            direct=_fees(row, columns["Direct"]),
            regular=_fees(row, columns["Regular"]),
        )
        for (code, name), row in newest.items()
    ]


def _fees(row: tuple, columns: dict[str, int]) -> Fees | None:
    values = {part: row[at] for part, at in columns.items()}
    if not all(isinstance(value, (int, float)) for value in values.values()) or values["total"] <= 0:
        return None
    return Fees(**{part: float(value) for part, value in values.items()})
