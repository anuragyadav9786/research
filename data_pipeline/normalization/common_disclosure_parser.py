"""One reader for any fund house's monthly portfolio-disclosure workbook.

The ABSL and Motilal parsers each hard-code one file's column positions.
SEBI prescribes what every fund house must publish (instrument, ISIN,
industry/rating, quantity, market value, % of net assets), so the files
differ in arrangement rather than substance. This reader finds each
column from its header text and works out the units from the sheet's own
figures, so a new fund house normally needs no new code.

Built against the real 30 November 2026 files of SBI, Aditya Birla Sun
Life, Axis, HDFC, Bandhan, UTI, Kotak, Tata and ICICI. Real differences between them:

- Column order, including HDFC putting ISIN before the name and its
  category labels in the ISIN column.
- "% to NAV" on a 0-100 scale (SBI, HDFC) or as a fraction (ABSL, Axis,
  Bandhan), and yields scaled independently of it.
- Weights too small to print shown as a footnote mark ("#", "$0.00%").
- Futures and options printed in the table: Axis counts them in the
  grand total, Bandhan does not.
- One workbook for the whole fund house, or one per fund; UTI prints all
  its funds one below the other in a single sheet.
- Kotak's name heading spans three columns, and the name itself is in the
  last of them.
- Tata numbers its headings and cash lines ("J) REPO"), puts "TOTAL" at the
  end of a total's label, repeats the header row before its debt, and lists
  short futures among the shares without counting them.
- ICICI prints each heading's subtotal on the heading itself, so headings
  look like holdings without an ISIN or quantity.
- UTI files government bonds and fund units under "Money Market
  Instruments", and Tata a fund of fund's units under equity, so the ISIN
  and name tell them apart.

Nothing is guessed: a sheet that cannot be read confidently is returned
with `problems` filled in, and callers must hold it back.
"""
from __future__ import annotations

import io
import re
import zipfile
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any, Iterator, Sequence

import openpyxl
import xlrd

from data_pipeline.normalization.disclosure_types import DisclosureHolding, DisclosureScheme

__all__ = ["DisclosureFileError", "ParsedDisclosure", "ParsedWorkbook", "parse_disclosure_file"]

_LAKH = 100_000
_HEADER_SEARCH_ROWS = 40
# Real files are a few MB; this only stops a corrupt or hostile archive
# from expanding without limit.
_MAX_UNCOMPRESSED_BYTES = 200 * 1024 * 1024

# How far a sheet's own figures may disagree before it is held back.
_WEIGHT_TOTAL_TOLERANCE = 0.5  # percentage points
_ROW_WEIGHT_TOLERANCE = 0.1  # percentage points
_VALUE_TOTAL_TOLERANCE = 0.0001  # fraction of the stated total


class DisclosureFileError(ValueError):
    """The file as a whole is not a readable portfolio workbook."""


@dataclass
class ParsedDisclosure:
    scheme: DisclosureScheme
    problems: list[str] = field(default_factory=list)
    # Futures/options the file prints but leaves out of its own total, so
    # they are exposure notes rather than part of the fund's 100%.
    excluded_derivatives: list[str] = field(default_factory=list)


@dataclass
class ParsedWorkbook:
    disclosures: list[ParsedDisclosure] = field(default_factory=list)
    # Sheets without a holdings table: index pages, derivative annexures.
    # Listed so a real fund sheet landing here is visible.
    ignored_sheets: list[str] = field(default_factory=list)


@dataclass
class _Columns:
    # First and last column under the name heading; the same one unless the
    # heading spans several, and then the name is the last text among them.
    name: int
    name_end: int
    isin: int
    industry_or_rating: int | None
    quantity: int | None
    market_value: int
    weight: int
    ytm: int | None
    ytc: int | None


# Internal only: stored as "other", the database has no derivative type.
_DERIVATIVE = "derivative"

# Section label -> instrument type; first match wins, so specific labels
# come before the general ones they contain. None keeps the current type
# (a listing-status sub-heading says nothing about the instrument).
_SECTION_TYPES: list[tuple[re.Pattern[str], str | None]] = [
    (re.compile(pattern), instrument_type)
    for pattern, instrument_type in [
        (r"foreign investments|foreign securities|overseas etf|(international|overseas) exchange traded", "foreign_security"),
        (r"mutual fund units|units of mutual funds?|overseas mutual fund", "mutual_fund_unit"),
        (r"alternative investment fund|\baif\b|corporate debt market development", "other"),
        (r"real estate investment trust|infrastructure investment trust|\breits?\b|\binvits?\b", "reit_invit"),
        (r"derivative positions", "cash_equivalent"),
        (r"derivative|futures|options|swaps|\birs\b", _DERIVATIVE),
        (r"securiti[sz]ed debt", "securitised_debt"),
        (r"privately placed debentures?", "debt"),
        (r"physical commodities|commodities exchange|commodities related", "other"),
        (r"government securities|\bstrips\b", "government_security"),
        (r"treps|reverse repo|tri-?party|current assets|net receivable|term deposit|\bmargin\b", "cash_equivalent"),
        (r"money market|treasury bill|certificates? of deposit|commercial papers?|bills re-? ?discounting", "money_market"),
        (r"exchange traded funds?", "mutual_fund_unit"),
        (r"debt instruments|non[- ]convertible|convertible debenture|zero coupon|floating rate note", "debt"),
        (r"\b(un)?listed\b|privately placed", None),
        (r"^equity\b|equity shares|^preference shares", "equity"),
        (r"^(gold|silver|others)$", "other"),
    ]
]
# Cash lines are cash whichever section they are printed under.
_CASH_ROW_RE = re.compile(
    r"^(treps|repo\b|tri-?party repo|(clearcorp )?reverse repo|net (current (assets|liabilities)|receivable|payable)"
    r"|margin amount|cash\b)"
)
# ICICI's "Reverse Repo" is a heading when dated lines ("Reverse Repo
# (12/1/2026)") follow it, and otherwise the holding itself.
_DATED_REPO_RE = re.compile(r"^reverse repo ?\(\d")
_OPTION_RE = re.compile(r"\b(put|call) option\b|\(covered call\)", re.IGNORECASE)
_NET_CURRENT_ASSETS_RE = re.compile(r"^net current assets")
_SECTOR_TYPES = {"equity", "reit_invit", "foreign_security"}
_RATING_TYPES = {"debt", "securitised_debt", "government_security", "money_market"}

_TOTAL_RE = re.compile(r"^(sub[ -]?total|total)\b|\btotal$")
_GRAND_TOTAL_RE = re.compile(r"^(grand total|total net assets|net assets$)")
# Indian ISINs: a digit after "IN" is a government issuer (IN0 central,
# IN1-IN4 states); companies are INE and funds INF. Axis lists government
# bonds under plain "Debt Instruments", so the ISIN is what tells them apart.
_GOVERNMENT_ISIN_RE = re.compile(r"^IN\d")
_ISIN_RE = re.compile(r"^[A-Z]{2}[A-Z0-9]{9}[0-9]$")
# The government paper that really is a money-market instrument.
_TREASURY_BILL_RE = re.compile(r"\b(t-? ?bills?|treasury|tb|cmb|cash management)\b|\bdays\b", re.IGNORECASE)
# Printed before the name: "EQ - ", "** ", "** - ", "(I) ", "J) ".
_KIND_PREFIX_RE = re.compile(r"^((EQ|REIT|INVIT)\s*-\s*|\*+\s*(-\s*)?|\([IVX]+\)\s*|[A-Z]\)\s*)")
_FUND_START_RE = re.compile(r"^scheme code\s*\w+starts$", re.IGNORECASE)
_IN_LAKHS_RE = re.compile(r"\bla(kh|c)", re.IGNORECASE)
_NO_DESCRIPTOR = {"", "-", "not applicable"}
_TRAILING_MARKS_RE = re.compile(r"[\s*#^~@$£!]+$")
# "#", "@", "$0.00%", "^", "0.00 #": each file's mark for "too small to print".
_NEGLIGIBLE_WEIGHT_RE = re.compile(r"^([#@$^*~<]+\s*(0?\.0+\s*%?)?|0?\.0+\s*%?\s*[#@$^*~]+)$")

_AS_ON_RE = re.compile(r"\bas (?:on|of|at)\b", re.IGNORECASE)
_DATE_PATTERNS: list[tuple[re.Pattern[str], tuple[str, ...]]] = [
    (re.compile(r"[A-Za-z]+ \d{1,2},? ?\d{4}"), ("%B %d %Y", "%b %d %Y")),
    (re.compile(r"\d{1,2}[- ][A-Za-z]+[- ,]+\d{4}"), ("%d %B %Y", "%d %b %Y")),
    (re.compile(r"\d{1,2}[/.-]\d{1,2}[/.-]\d{4}"), ("%d %m %Y",)),
    (re.compile(r"\d{1,2}[/.-]\d{1,2}[/.-]\d{2}\b"), ("%d %m %y",)),
]
_FUND_NAME_RE = re.compile(r"\b(fund|funds|fof|etf|fmp|plan|scheme|yojna)\b", re.IGNORECASE)
_NOT_A_FUND_NAME_RE = re.compile(r"mutual fund$|^\(?an? (open|close|interval)|^scheme name|\bas on\b", re.IGNORECASE)
_PORTFOLIO_OF_RE = re.compile(r"^portfolio of (.+?) as on\b", re.IGNORECASE)
_DESCRIPTION_RE = re.compile(r"\s*\(\s*an? (open|close|interval).*$", re.IGNORECASE | re.DOTALL)


def parse_disclosure_file(file_bytes: bytes) -> ParsedWorkbook:
    """Every fund in one published file: `.xlsx`, `.xls`, or a ZIP of them."""
    result = ParsedWorkbook()
    for title, rows in _read_sheets(file_bytes):
        for fund_rows in _split_funds(rows):
            header = _find_header(fund_rows)
            if header is None:
                result.ignored_sheets.append(title)
            else:
                result.disclosures.append(_parse_sheet(title, fund_rows, *header))
    if not result.disclosures:
        raise DisclosureFileError("no sheet in this file contains a holdings table")
    return result


def _read_sheets(file_bytes: bytes) -> Iterator[tuple[str, list[Sequence[Any]]]]:
    if file_bytes.startswith(b"\xd0\xcf\x11\xe0"):
        try:
            book = xlrd.open_workbook(file_contents=file_bytes, on_demand=True)
        except xlrd.XLRDError as exc:
            raise DisclosureFileError(f"unreadable .xls file: {exc}") from exc
        for title in book.sheet_names():
            sheet = book.sheet_by_name(title)
            yield title, [sheet.row_values(r) for r in range(sheet.nrows)]
            book.unload_sheet(title)
        return

    try:
        archive = zipfile.ZipFile(io.BytesIO(file_bytes))
    except zipfile.BadZipFile as exc:
        raise DisclosureFileError("not an .xlsx, .xls or .zip file") from exc
    with archive:
        if sum(entry.file_size for entry in archive.infolist()) > _MAX_UNCOMPRESSED_BYTES:
            raise DisclosureFileError("file is too large when unpacked")
        names = archive.namelist()
        if "[Content_Types].xml" not in names:
            workbooks = [n for n in names if n.lower().endswith((".xls", ".xlsx"))]
            if not workbooks:
                raise DisclosureFileError("the .zip contains no Excel file")
            for name in workbooks:
                yield from _read_sheets(archive.read(name))
            return

    workbook = openpyxl.load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
    try:
        for sheet in workbook.worksheets:
            yield sheet.title, list(sheet.iter_rows(values_only=True))
    finally:
        workbook.close()


def _split_funds(rows: list[Sequence[Any]]) -> list[list[Sequence[Any]]]:
    """One block of rows per fund; the whole sheet unless it marks where
    each fund starts."""
    starts = [i for i, row in enumerate(rows) if row and _FUND_START_RE.match(_text(row[0]))]
    if not starts:
        return [rows]
    return [rows[start:end] for start, end in zip(starts, [*starts[1:], len(rows)])]


def _text(value: Any) -> str:
    return " ".join(value.split()) if isinstance(value, str) else ""


def _number(value: Any) -> float | None:
    return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else None


def _cell(row: Sequence[Any], index: int | None) -> Any:
    return row[index] if index is not None and index < len(row) else None


def _name_text(row: Sequence[Any], columns: _Columns) -> str:
    return next((t for t in map(_text, reversed(row[columns.name : columns.name_end + 1])) if t), "")


def _find_header(rows: list[Sequence[Any]]) -> tuple[int, _Columns, bool] | None:
    """(header row index, columns, whether values are stated in lakhs)."""
    for i, row in enumerate(rows[:_HEADER_SEARCH_ROWS]):
        labels = [_text(cell).lower() for cell in row]

        def first(pattern: str) -> int | None:
            return next((j for j, label in enumerate(labels) if re.search(pattern, label)), None)

        name, isin = first(r"name of (the )?instrument|instrument name"), first(r"^isin")
        market_value, weight = first(r"(market|mkt).*val"), first(r"^% (to|of) ")
        if name is None or isin is None or market_value is None or weight is None:
            continue
        name_end = name
        while name_end + 1 < len(labels) and not labels[name_end + 1]:
            name_end += 1
        columns = _Columns(
            name=name,
            name_end=name_end,
            isin=isin,
            industry_or_rating=first(r"industry|rating"),
            quantity=first(r"^quantity"),
            market_value=market_value,
            weight=weight,
            ytm=first(r"^(ytm|yield(?! to call))"),
            ytc=first(r"^~?\s*(ytc|yield to call)"),
        )
        stated_unit = [labels[market_value], *(_text(cell) for above in rows[:i] for cell in above)]
        return i, columns, any(_IN_LAKHS_RE.search(text) for text in stated_unit)
    return None


def _is_heading_with_subtotal(row: Sequence[Any], columns: _Columns) -> bool:
    label = _name_text(row, columns).lower()
    if _text(_cell(row, columns.isin)) or _number(_cell(row, columns.quantity)) is not None:
        return False
    if _CASH_ROW_RE.match(label):
        return False
    return any(pattern.search(label) for pattern, _ in _SECTION_TYPES)


def _parse_sheet(
    title: str, rows: list[Sequence[Any]], header_index: int, columns: _Columns, in_lakhs: bool
) -> ParsedDisclosure:
    intro = rows[:header_index]
    scheme_name, as_of_date = _find_scheme_name(intro), _find_as_of_date(intro)
    scheme = DisclosureScheme(
        short_code=title, scheme_name=scheme_name or title, as_of_date=as_of_date or date.min
    )
    parsed = ParsedDisclosure(scheme=scheme)
    if scheme_name is None:
        parsed.problems.append("fund name not found")
    if as_of_date is None:
        parsed.problems.append("portfolio date not found")
    if not in_lakhs:
        parsed.problems.append("market value is not stated in lakhs")

    stated_total: float | None = None
    instrument_type: str | None = None
    group: list[float] = []  # values printed since the last heading or total
    first_valued = next((row for row in rows[header_index + 1 :] if _number(_cell(row, columns.market_value))), ())
    labels = [_name_text(row, columns).lower() for row in rows[header_index + 1 :]]
    prints_subtotal_rows = any(_TOTAL_RE.search(label) and not _GRAND_TOTAL_RE.match(label) for label in labels)
    headings_have_subtotals = not prints_subtotal_rows and _is_heading_with_subtotal(first_valued, columns)
    has_dated_repos = any(map(_DATED_REPO_RE.match, labels))
    for row in rows[header_index + 1 :]:
        # HDFC prints section labels in a different column from names, so
        # a row's label is its first real text wherever that sits.
        label = next((t for t in map(_text, row) if t and t != "|"), "").lower()
        market_value = _number(_cell(row, columns.market_value))
        if _GRAND_TOTAL_RE.match(label) or (scheme_name and label == f"total : {scheme_name.lower()}"):
            stated_total = market_value
            break  # notes and annexures below use unrelated columns
        if _TOTAL_RE.search(label):
            group = []
            continue
        if headings_have_subtotals and has_dated_repos and label == "reverse repo":
            continue
        name = _TRAILING_MARKS_RE.sub("", _KIND_PREFIX_RE.sub("", _name_text(row, columns)))
        if market_value is None or (headings_have_subtotals and _is_heading_with_subtotal(row, columns)):
            # Only a row without a value can be a section label, so a
            # company called "... Gold Ltd" never changes the section.
            instrument_type = _section_type(label, instrument_type)
            group = []
            continue
        # HDFC's "Net Current Assets" is a line of its own; Bandhan's sums
        # the cash lines just above it, and counting both would double them.
        if group and _NET_CURRENT_ASSETS_RE.match(name.lower()) and abs(sum(group) - market_value) < 0.02:
            group = []
            continue
        group.append(market_value)
        if not name:
            if market_value:
                scheme.skipped_rows.append(f"value {market_value} has no instrument name")
            continue

        quantity = _number(_cell(row, columns.quantity))
        row_type = "cash_equivalent" if _CASH_ROW_RE.match(name.lower()) else instrument_type
        if row_type is not None and ((quantity or 0) < 0 or _OPTION_RE.search(name)):
            row_type = _DERIVATIVE  # a fund can only be short through futures or options
        weight = _parse_weight(_cell(row, columns.weight))
        if row_type is None or weight is None:
            reason = "no section heading above it" if row_type is None else "unreadable weight"
            scheme.skipped_rows.append(f"{name!r}: {reason}")
            continue
        isin = _text(_cell(row, columns.isin)).upper()
        if row_type == "debt" and _GOVERNMENT_ISIN_RE.match(isin):
            row_type = "government_security"
        elif row_type == "money_market" and _GOVERNMENT_ISIN_RE.match(isin) and not _TREASURY_BILL_RE.search(name):
            row_type = "government_security"
        elif row_type in ("equity", "money_market") and isin.startswith("INF"):
            row_type = "mutual_fund_unit"
        descriptor = _text(_cell(row, columns.industry_or_rating))
        if descriptor.lower() in _NO_DESCRIPTOR:
            descriptor = None
        scheme.holdings.append(
            DisclosureHolding(
                instrument_name=name,
                isin=isin if _ISIN_RE.match(isin) else None,
                sector=descriptor if row_type in _SECTOR_TYPES else None,
                credit_rating=descriptor if row_type in _RATING_TYPES else None,
                quantity=quantity,
                market_value_rupees=market_value * _LAKH,
                weight_pct=weight,
                ytm_pct=_number(_cell(row, columns.ytm)),
                ytc_pct=_number(_cell(row, columns.ytc)),
                instrument_type=row_type,
            )
        )

    _drop_uncounted_derivatives(parsed, stated_total)
    _normalize_scales(scheme.holdings, stated_total)
    parsed.problems.extend(_check(scheme, stated_total))
    return parsed


def _section_type(label: str, current: str | None) -> str | None:
    for pattern, instrument_type in _SECTION_TYPES:
        if pattern.search(label):
            return current if instrument_type is None else instrument_type
    return current


def _parse_weight(raw: Any) -> float | None:
    number = _number(raw)
    if number is not None:
        return number
    return 0.0 if _NEGLIGIBLE_WEIGHT_RE.match(_text(raw)) else None


def _adds_up(value_total: float, stated_total: float) -> bool:
    return abs(value_total - stated_total) <= abs(stated_total) * _VALUE_TOTAL_TOLERANCE


def _drop_uncounted_derivatives(parsed: ParsedDisclosure, stated_total: float | None) -> None:
    """Leaves derivatives out only when the file's own total proves it did
    the same; otherwise they stay and `_check` judges the sheet."""
    holdings = parsed.scheme.holdings
    derivatives = [h for h in holdings if h.instrument_type == _DERIVATIVE]
    if derivatives and stated_total:
        everything = sum(h.market_value_rupees for h in holdings) / _LAKH
        without = everything - sum(h.market_value_rupees for h in derivatives) / _LAKH
        if not _adds_up(everything, stated_total) and _adds_up(without, stated_total):
            parsed.excluded_derivatives = [h.instrument_name for h in derivatives]
            parsed.scheme.holdings = [h for h in holdings if h.instrument_type != _DERIVATIVE]
    for h in parsed.scheme.holdings:
        if h.instrument_type == _DERIVATIVE:
            h.instrument_type = "other"


def _normalize_scales(holdings: list[DisclosureHolding], stated_total: float | None) -> None:
    """Puts weights and yields on a 0-100 scale, in place. Each column's
    scale is read from its own figures because the two differ within one
    real sheet (see motilal_disclosure_parser._parse_ytm)."""
    shares = sum(abs(h.market_value_rupees) for h in holdings) / _LAKH / abs(stated_total) if stated_total else 0
    # Printed weights per unit of true share: about 1 for a file of
    # fractions, about 100 for a file of percentages.
    if shares and sum(abs(h.weight_pct) for h in holdings) / shares < 10:
        for h in holdings:
            h.weight_pct *= 100
    yields = [abs(y) for h in holdings for y in (h.ytm_pct, h.ytc_pct) if y]
    # Yields run at several percent, so a sheet whose largest is below
    # 0.5 is storing fractions.
    if yields and max(yields) < 0.5:
        for h in holdings:
            h.ytm_pct = h.ytm_pct * 100 if h.ytm_pct is not None else None
            h.ytc_pct = h.ytc_pct * 100 if h.ytc_pct is not None else None


def _check(scheme: DisclosureScheme, stated_total: float | None) -> list[str]:
    if not scheme.holdings:
        return ["no holdings found"]
    problems: list[str] = []
    if scheme.skipped_rows:
        problems.append(f"{len(scheme.skipped_rows)} row(s) could not be read")
    weight_total = sum(h.weight_pct for h in scheme.holdings)
    if abs(weight_total - 100) > _WEIGHT_TOTAL_TOLERANCE:
        problems.append(f"weights add up to {weight_total:.2f}%, not 100%")
    if not stated_total:
        return [*problems, "grand total not found"]

    value_total = sum(h.market_value_rupees for h in scheme.holdings) / _LAKH
    if not _adds_up(value_total, stated_total):
        problems.append(f"values add up to {value_total:.2f} lakh, but the file states {stated_total:.2f}")
    # A wrong column or a wrong scale can still add up; it cannot also
    # agree with each row's own share of the total. Fund houses put the
    # rounding of hundreds of rows into a cash line, so cash gets more room.
    mismatched = [
        h.instrument_name
        for h in scheme.holdings
        if abs(h.weight_pct - h.market_value_rupees / _LAKH / stated_total * 100)
        > (_WEIGHT_TOTAL_TOLERANCE if h.instrument_type == "cash_equivalent" else _ROW_WEIGHT_TOLERANCE)
    ]
    if mismatched:
        problems.append(f"{len(mismatched)} weight(s) disagree with their value, e.g. {mismatched[0]!r}")
    return problems


def _find_scheme_name(intro: list[Sequence[Any]]) -> str | None:
    cells = [_text(cell) for row in intro for cell in row]
    cells = [cell for cell in cells if cell]
    for i, cell in enumerate(cells[:-1]):
        if cell.lower().startswith("scheme name"):
            return cells[i + 1]
        if cell.lower().startswith("scheme:"):
            return cell.split(":", 1)[1].strip()
    for cell in cells:
        if match := _PORTFOLIO_OF_RE.match(cell):
            return match.group(1)
    for cell in cells:
        name = _DESCRIPTION_RE.sub("", cell)
        if _FUND_NAME_RE.search(name) and not _NOT_A_FUND_NAME_RE.search(name):
            return name
    return None


def _find_as_of_date(intro: list[Sequence[Any]]) -> date | None:
    for row in intro:
        if not any(_AS_ON_RE.search(_text(cell)) for cell in row):
            continue
        for cell in row:
            if isinstance(cell, datetime):
                return cell.date()
            found = _parse_date(_text(cell))
            if found is not None:
                return found
    return None


def _parse_date(text: str) -> date | None:
    for pattern, formats in _DATE_PATTERNS:
        for match in pattern.findall(text):
            cleaned = " ".join(re.split(r"[\s,/.-]+", match))
            for fmt in formats:
                try:
                    return datetime.strptime(cleaned, fmt).date()
                except ValueError:
                    continue
    return None
