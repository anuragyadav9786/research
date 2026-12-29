"""AMFI's official list of large, mid and small companies.

SEBI's circular of 6 October 2017 has AMFI rank every listed company by its
average market value over six months: the biggest 100 are large cap, the next
150 mid cap, all others small cap. A new list comes out in early January and
early July, as an Excel file linked from PAGE_URL.
"""
from __future__ import annotations

import io
import re
from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime
from urllib.parse import unquote, urljoin

import httpx
import openpyxl

PAGE_URL = "https://www.amfiindia.com/otherdata/categorisation-of-stocks"
TIMEOUT_SECONDS = 60.0

_CATEGORIES = {"large cap": "large_cap", "mid cap": "mid_cap", "small cap": "small_cap"}
_FILE_LINK = re.compile(r"[^\s\"'<>\\]+\.xlsx", re.IGNORECASE)
_PERIOD_END = re.compile(r"(30|31)[\s_-]*(Jun|Dec)[a-z]*[\s_-]*(20\d\d)", re.IGNORECASE)


class CompanySizeListError(RuntimeError):
    """The list could not be fetched, or is not the list we expect."""


@dataclass(frozen=True)
class CompanySizeList:
    period_end: date
    category_by_isin: dict[str, str]


def _period_end(text: str) -> date | None:
    found = _PERIOD_END.search(text)
    if found is None:
        return None
    day, month, year = found.groups()
    return datetime.strptime(f"{day} {month.title()} {year}", "%d %b %Y").date()


def newest_list_url(page: str) -> str:
    """The page does not keep its links in date order, so the date in each
    file's name decides."""
    dated = {}
    for link in _FILE_LINK.findall(page):
        if end := _period_end(unquote(link).rsplit("/", 1)[-1]):
            dated[end] = urljoin(PAGE_URL, link)
    if not dated:
        raise CompanySizeListError(f"No dated Excel list is linked from {PAGE_URL}")
    return dated[max(dated)]


def parse_company_sizes(content: bytes) -> CompanySizeList:
    sheet = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True).worksheets[0]
    rows = sheet.iter_rows(values_only=True)
    period_end = None
    isin_column = category_column = None
    for row in rows:
        cells = [str(cell or "").strip().lower() for cell in row]
        period_end = period_end or next((end for cell in cells if (end := _period_end(cell))), None)
        if "isin" in cells:
            isin_column = cells.index("isin")
            category_column = next((i for i, cell in enumerate(cells) if cell.startswith("categori")), None)
            break
    if period_end is None or isin_column is None or category_column is None:
        raise CompanySizeListError("The list's date, ISIN column or category column was not found")

    categories: dict[str, str] = {}
    for row in rows:
        isin = str(row[isin_column] or "").strip().upper()
        if not isin:
            continue
        category = _CATEGORIES.get(str(row[category_column] or "").strip().lower())
        if category is None:
            raise CompanySizeListError(f"{isin} has an unknown category: {row[category_column]!r}")
        categories[isin] = category

    counts = Counter(categories.values())
    if counts["large_cap"] != 100 or counts["mid_cap"] != 150 or counts["small_cap"] < 1000:
        raise CompanySizeListError(f"Expected 100 large, 150 mid and all other companies small, got {dict(counts)}")
    return CompanySizeList(period_end, categories)


def fetch_company_sizes() -> CompanySizeList:
    try:
        with httpx.Client(timeout=TIMEOUT_SECONDS, follow_redirects=True) as client:
            page = client.get(PAGE_URL).raise_for_status()
            file = client.get(newest_list_url(page.text)).raise_for_status()
    except httpx.HTTPError as exc:
        raise CompanySizeListError(f"Could not fetch AMFI's list: {exc}") from exc
    return parse_company_sizes(file.content)
