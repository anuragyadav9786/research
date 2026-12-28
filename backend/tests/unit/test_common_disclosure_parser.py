"""Unit tests for the common portfolio-disclosure reader.

Small workbooks built in memory, each copying one real layout seen in the
30 November 2026 files (see the parser's module docstring). The real
files are the fund houses' own and are not committed.
"""
import io
import zipfile
from datetime import date, datetime

import openpyxl
import pytest

from data_pipeline.normalization.common_disclosure_parser import DisclosureFileError, parse_disclosure_file

AXIS_HEADER = ["", "Name of the Instrument", "ISIN", "Industry / Rating", "Quantity",
               "Market/Fair Value\n (Rs. in Lakhs)", "% to Net\n Assets", "YTM~", "YTC^"]
HDFC_HEADER = ["", "ISIN", "Coupon (%)", "Name Of the Instrument", "Industry+ /Rating", "Quantity",
               "Market/ Fair Value (Rs. in Lacs.)", "% to NAV", "Yield", "~YTC (AT1/Tier 2 bonds)"]
SBI_HEADER = [None, None, "Name of the Instrument / Issuer", "ISIN", "Rating / Industry^", "Quantity",
              "Market value\n(Rs. in Lakhs)", "% to AUM", "YTM %", "YTC % ##", "Notes & Symbols"]


def _workbook(**sheets: list[list]) -> bytes:
    book = openpyxl.Workbook()
    book.remove(book.active)
    for title, rows in sheets.items():
        sheet = book.create_sheet(title)
        for row in rows:
            sheet.append(row)
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


def _axis(*rows: list, header: list = AXIS_HEADER) -> bytes:
    return _workbook(AXISTST=[
        ["AXISTST", "Axis Test Fund"],
        [],
        ["", "Monthly Portfolio Statement as on November 30, 2026"],
        header,
        *rows,
    ])


def _only(file_bytes: bytes):
    [parsed] = parse_disclosure_file(file_bytes).disclosures
    return parsed


def test_fraction_weights_and_yields_become_percentages():
    parsed = _only(_axis(
        ["", "Equity & Equity related"],
        ["", "(a) Listed / awaiting listing on Stock Exchanges"],
        ["A1", "HDFC Bank Limited", "INE040A01034", "Banks", 1000, 60.0, 0.6],
        ["", "Sub Total", None, None, None, 60.0, 0.6],
        ["", "Debt Instruments"],
        ["B1", "7.1% GOI 2034 **", "IN0020240019", "Sovereign", 500, 25.0, 0.25, 0.0712],
        ["B2", "7.8% Test Finance Limited", "INE001A07AB1", "CRISIL AAA", 100, 15.0, 0.15, 0.081],
        ["", "Grand Total", None, None, None, 100.0, 1.0],
        ["", "A note below the table", None, None, None, 999.0, 9.0],
    ))
    assert parsed.problems == []
    assert parsed.scheme.scheme_name == "Axis Test Fund"
    assert parsed.scheme.as_of_date == date(2026, 11, 30)
    equity, gilt, bond = parsed.scheme.holdings
    assert (equity.weight_pct, equity.sector, equity.credit_rating) == (60.0, "Banks", None)
    assert equity.market_value_rupees == 6_000_000
    assert (gilt.instrument_name, gilt.instrument_type) == ("7.1% GOI 2034", "government_security")
    assert (bond.instrument_type, bond.credit_rating, bond.sector) == ("debt", "CRISIL AAA", None)
    assert bond.ytm_pct == pytest.approx(8.1)


def test_isin_first_layout_with_labels_in_the_isin_column():
    parsed = _only(_workbook(HDFCTST=[
        ["HDFC FMP 1876D March 2022 (A Close Ended Income Scheme with tenure 1876 days)"],
        ["Portfolio as on 30-Nov-2026"],
        HDFC_HEADER,
        ["", "EQUITY & EQUITY RELATED"],
        ["|", "INE040A01034", None, "HDFC Bank Ltd.£^", "Banks", 10, 90.0, 90.0],
        ["", "Sub Total", None, None, None, None, 90.0, 90.0],
        ["", "OTHERS"],
        ["", "Net Current Assets"],
        ["", None, None, "Net Current Assets", None, None, 10.0, 10.0],
        ["", "Grand Total", None, None, None, None, 100.0, 100.0],
    ]))
    assert parsed.problems == []
    assert parsed.scheme.scheme_name == "HDFC FMP 1876D March 2022"
    assert [(h.instrument_name, h.instrument_type, h.weight_pct) for h in parsed.scheme.holdings] == [
        ("HDFC Bank Ltd.", "equity", 90.0),
        ("Net Current Assets", "cash_equivalent", 10.0),
    ]


def test_labelled_scheme_name_real_date_cell_and_negligible_weight_mark():
    parsed = _only(_workbook(SOF=[
        [None, None, "SBI Mutual Fund", "057"],
        [None, None, "SCHEME NAME :", "SBI Overnight Fund"],
        [None, None, "PORTFOLIO STATEMENT AS ON :", datetime(2026, 11, 30)],
        SBI_HEADER,
        [None, None, "MONEY MARKET INSTRUMENTS"],
        [None, None, "Treasury Bills"],
        [None, 1, "91 DAY T-BILL 01.12.26", "IN002026X111", "Sovereign", 5, 99.999, 100.0, 5.5],
        [None, 2, "TREPS", None, None, None, 0.001, "#"],
        [None, None, "Term Deposits Placed as Margins", None, None, None, "NIL", "NIL"],
        [None, None, "GRAND TOTAL (AUM)", None, None, None, 100.0, 100.0],
    ]))
    assert parsed.problems == []
    assert (parsed.scheme.scheme_name, parsed.scheme.as_of_date) == ("SBI Overnight Fund", date(2026, 11, 30))
    bill, treps = parsed.scheme.holdings
    assert (bill.instrument_type, bill.ytm_pct) == ("money_market", 5.5)
    assert (treps.instrument_type, treps.weight_pct) == ("cash_equivalent", 0.0)


FUTURES = [
    ["", "Equity & Equity related"],
    ["A1", "Test Bank Limited", "INE040A01034", "Banks", 1000, 100.0, 1.0],
    ["", "Derivatives"],
    ["", "Index / Stock Futures"],
    ["F1", "Test Bank Limited December 2026 Future", None, None, -1000, -40.0, -0.4],
]


def test_futures_left_out_only_when_the_files_own_total_leaves_them_out():
    parsed = _only(_axis(*FUTURES, ["", "GRAND TOTAL", None, None, None, 100.0, 1.0]))
    assert parsed.problems == []
    assert len(parsed.scheme.holdings) == 1
    assert parsed.excluded_derivatives == ["Test Bank Limited December 2026 Future"]


def test_futures_kept_when_the_files_total_counts_them():
    parsed = _only(_axis(
        *FUTURES,
        ["", "Others"],
        ["", "Net Receivables / (Payables)", None, None, None, 40.0, 0.4],
        ["", "GRAND TOTAL", None, None, None, 100.0, 1.0],
    ))
    assert parsed.problems == []
    assert [h.instrument_type for h in parsed.scheme.holdings] == ["equity", "other", "cash_equivalent"]
    assert parsed.excluded_derivatives == []


def test_net_current_assets_that_sums_the_lines_above_is_not_counted_twice():
    parsed = _only(_axis(
        ["", "Equity & Equity related"],
        ["A1", "Test Bank Limited", "INE040A01034", "Banks", 1000, 90.0, 0.9],
        ["", "Subtotal", None, None, None, 90.0, 0.9],
        ["", "Cash / Bank Balance", None, None, None, 4.0, 0.04],
        ["", "Net Receivables/Payables", None, None, None, 6.0, 0.06],
        ["", "Net Current Assets", None, None, None, 10.0, 0.1],
        ["", "GRAND TOTAL", None, None, None, 100.0, 1.0],
    ))
    assert parsed.problems == []
    assert len(parsed.scheme.holdings) == 3


@pytest.mark.parametrize(
    ("rows", "expected"),
    [
        ([["A1", "Test Bank Limited", "INE040A01034", "Banks", 1, 60.0, 0.6],
          ["", "Grand Total", None, None, None, 100.0, 1.0]], "weights add up to 60.00%"),
        ([["A1", "Test Bank Limited", "INE040A01034", "Banks", 1, 50.0, 0.7],
          ["A2", "Other Bank Limited", "INE090A01021", "Banks", 1, 50.0, 0.3],
          ["", "Grand Total", None, None, None, 100.0, 1.0]], "disagree with their value"),
        ([["A1", "Test Bank Limited", "INE040A01034", "Banks", 1, 100.0, "n/a"],
          ["", "Grand Total", None, None, None, 100.0, 1.0]], "no holdings found"),
        ([["A1", "Test Bank Limited", "INE040A01034", "Banks", 1, 100.0, 1.0]], "grand total not found"),
    ],
)
def test_figures_that_do_not_agree_are_reported(rows, expected):
    parsed = _only(_axis(["", "Equity & Equity related"], *rows))
    assert any(expected in problem for problem in parsed.problems)


def test_values_not_stated_in_lakhs_are_reported():
    header = [*AXIS_HEADER]
    header[5] = "Market Value (Rs. in Crores)"
    parsed = _only(_axis(
        ["", "Equity"],
        ["A1", "Test Bank Limited", "INE040A01034", "Banks", 1, 100.0, 1.0],
        ["", "Grand Total", None, None, None, 100.0, 1.0],
        header=header,
    ))
    assert parsed.problems == ["market value is not stated in lakhs"]


def test_reads_a_zip_and_lists_sheets_without_holdings():
    rows = [
        ["AXISTST", "Axis Test Fund"],
        ["", "Portfolio as on November 30, 2026"],
        AXIS_HEADER,
        ["", "Equity"],
        ["A1", "Test Bank Limited", "INE040A01034", "Banks", 1, 100.0, 1.0],
        ["", "Grand Total", None, None, None, 100.0, 1.0],
    ]
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("portfolio.xlsx", _workbook(Index=[["Scheme Code", "Scheme Name"]], AXISTST=rows))
    result = parse_disclosure_file(buffer.getvalue())
    assert len(result.disclosures) == 1
    assert result.ignored_sheets == ["Index"]


@pytest.mark.parametrize("content", [b"<html>Access denied</html>", _workbook(Index=[["nothing here"]])])
def test_a_file_without_holdings_is_rejected(content):
    with pytest.raises(DisclosureFileError):
        parse_disclosure_file(content)


UTI_HEADER = ["", "Name of the Instrument / Issuer", "ISIN", "Rating / Industry", "Quantity",
              "Market value", "% to NAV", "YTM", "Yield to Call"]


def _uti_fund(code: str, name: str, *rows: list) -> list[list]:
    return [
        [f"SCHEME CODE{code}STARTS"],
        ["", f"SCHEME: {name}"],
        ["", "Portfolio Statement as on November 30, 2026 (Rs. in Lakhs)"],
        UTI_HEADER,
        *rows,
        ["", f"TOTAL : {name}", None, None, None, 100.0, 100.0],
        [],
        ["", "Futures", None, None, 5, 999.0, 50.0],
    ]


def test_one_sheet_holding_every_fund_is_split_into_funds():
    parsed = parse_disclosure_file(_workbook(ALL=[
        *_uti_fund("001", "UTI Test Equity Fund",
                   ["", "Equity & Equity related"],
                   ["", "EQ - HDFC Bank Limited", "INE040A01034", "Banks", 1000, 100.0, 100.0]),
        *_uti_fund("002", "UTI Test Money Fund",
                   ["", "Money Market Instruments"],
                   ["", "7.1% GOI 2034", "IN0020240019", "Sovereign", 500, 40.0, 40.0, 7.12, 0],
                   ["", "91 DAYS T-BILL 2027", "IN002026X123", "Sovereign", 500, 30.0, 30.0, 6.1, 0],
                   ["", "UTI Liquid Fund", "INF789F01XX0", "-", 500, 30.0, 30.0]),
    ])).disclosures

    assert [(p.scheme.scheme_name, p.problems) for p in parsed] == [
        ("UTI Test Equity Fund", []), ("UTI Test Money Fund", []),
    ]
    [bank] = parsed[0].scheme.holdings
    assert bank.instrument_name == "HDFC Bank Limited"
    assert bank.market_value_rupees == 100.0 * 100_000
    bond, bill, units = parsed[1].scheme.holdings
    assert [h.instrument_type for h in (bond, bill, units)] == [
        "government_security", "money_market", "mutual_fund_unit",
    ]


def test_a_name_heading_spanning_several_columns_takes_the_last_text():
    parsed = _only(_workbook(TST=[
        [None, None, "Portfolio of Kotak Test Fund as on 30-Nov-2026"],
        ["Name of Instrument", None, None, "ISIN Code", "Industry", "Yield", "Quantity",
         "Market Value (Rs.in Lacs)", "% to Net Assets"],
        ["Equity & Equity related"],
        [None, "Listed/Awaiting listing on Stock Exchange"],
        [None, " ", "STATE BANK OF INDIA.", "INE062A01020", "Banks", None, 7359, 60.0, 60.0],
        [None, " ", "Tiny Limited", "INE062B01020", "Banks", None, 1, 0.001, "0.00 #"],
        [None, None, None, None, "Total", None, None, 60.001, 60.0],
        ["Money Market Instruments"],
        [None, "CD", "HDFC BANK LTD.**", "INE040A16KO6", "CARE A1+", 7.7, 1500, 39.0, 39.0],
        ["Net Current Assets/(Liabilities)", None, None, None, None, None, None, 0.999, 1.0],
        [None, None, None, None, "Grand Total", None, None, 100.0, 100.0],
        ["Notes :"],
    ]))
    assert parsed.problems == []
    assert (parsed.scheme.scheme_name, parsed.scheme.as_of_date) == ("Kotak Test Fund", date(2026, 11, 30))
    assert [(h.instrument_name, h.weight_pct, h.instrument_type) for h in parsed.scheme.holdings] == [
        ("STATE BANK OF INDIA.", 60.0, "equity"),
        ("Tiny Limited", 0.0, "equity"),
        ("HDFC BANK LTD.", 39.0, "money_market"),
        ("Net Current Assets/(Liabilities)", 1.0, "cash_equivalent"),
    ]


def test_numbered_headings_trailing_totals_and_uncounted_short_futures():
    header = [None, "NAME OF THE INSTRUMENT", "YIELD ( IN % )", "INDUSTRY", "ISIN CODE", "QUANTITY",
              "MKT VAL(Rs. Lacs)", "% to NAV"]
    parsed = _only(_workbook(TST=[
        ["Index", "TATA TEST FUND"],
        [None, "Portfolio as on 30-11-26"],
        header,
        [None, "EQUITY & EQUITY RELATED"],
        [None, "A) LISTED/AWAITING LISTING ON STOCK EXCHANGES"],
        [None, "ICICI BANK LTD", "NA", "Banks", "INE090A01021", 100, 50.0, 50.0],
        [None, "TATA TEST ETF", "NA", "CAPITAL MARKETS", "INF277KA1984", 10, 20.0, 20.0],
        [None, "ICICI BANK LTD^", "NA", "Banks", "INE090A01021", -30, -15.0, -15.0],
        [None, "B) UNLISTED"],
        [None, "Nil", "Nil", "Nil", "Nil", "Nil", "Nil", "Nil"],
        [None, "EQUITY & EQUITY RELATED TOTAL", None, None, None, None, 70.0, 70.0],
        [None, "NAME OF THE INSTRUMENT", "YIELD ( IN % )", "RATINGS", *header[4:]],
        [None, "DEBT INSTRUMENTS"],
        [None, "(II) NON-CONVERTIBLE DEBENTURES/BONDS"],
        [None, "** 08.75 % LIC HOUSING FINANCE LTD - 08/12/2028", 8.47, "CRISIL-AAA", "INE115A07NP6", 4, 25.0, 25.0],
        [None, "NON-CONVERTIBLE DEBENTURES/BONDS TOTAL", None, None, None, None, 25.0, 25.0],
        [None, "J) REPO", None, None, None, None, 7.0, 7.0],
        [None, "PORTFOLIO TOTAL", None, None, None, None, 102.0, 102.0],
        [None, "NET CURRENT LIABILITIES", None, None, None, None, -2.0, -2.0],
        [None, "NET ASSETS", None, None, None, None, 100.0, 100],
    ]))
    assert parsed.problems == []
    assert parsed.scheme.as_of_date == date(2026, 11, 30)
    assert len(parsed.excluded_derivatives) == 1
    assert [(h.instrument_name, h.instrument_type) for h in parsed.scheme.holdings] == [
        ("ICICI BANK LTD", "equity"),
        ("TATA TEST ETF", "mutual_fund_unit"),
        ("08.75 % LIC HOUSING FINANCE LTD - 08/12/2028", "debt"),
        ("REPO", "cash_equivalent"),
        ("NET CURRENT LIABILITIES", "cash_equivalent"),
    ]


def test_headings_that_carry_their_subtotal_are_not_holdings():
    def heading(label, value, weight):
        return [None, label, "", "", "", "", value, weight, ""]

    parsed = _only(_workbook(TST=[
        [None, "ICICI Prudential Mutual Fund"],
        [None, "ICICI Prudential Test Fund"],
        [None, "Portfolio as on Nov 30,2026"],
        [None, "Company/Issuer/Instrument Name", "ISIN", "Coupon", "Industry/Rating", "Quantity",
         "Exposure/Market Value(Rs.Lakh)", "% to Nav", "Yield of the instrument"],
        heading("Equity & Equity Related Instruments", 69.0, 0.69),
        heading("Listed / Awaiting Listing On Stock Exchanges", 69.0, 0.69),
        [None, "JSW Steel Ltd.", "INE019A01038", "", "Ferrous Metals", 100, 70.0, 0.70, ""],
        [None, "JSW Steel Ltd. (Covered Call) $$", "", "", "", -10, -1.0, -0.01, ""],
        heading("Debt Instruments", "Nil", "Nil"),
        heading("Reverse Repo", 20.0, 0.20),
        [None, "Reverse Repo (12/1/2026)", None, None, None, None, 20.0, 0.20],
        heading("TREPS", 5.0, 0.05),
        heading("Others", 4.0, 0.04),
        [None, "Cash Margin - Derivatives", None, "", None, None, 4.0, 0.04, ""],
        heading("Net Current Assets", 2.0, 0.02),
        heading("Total Net Assets", 100.0, 1.0),
    ]))
    assert parsed.problems == []
    assert parsed.scheme.scheme_name == "ICICI Prudential Test Fund"
    assert [(h.instrument_name, round(h.weight_pct), h.instrument_type) for h in parsed.scheme.holdings] == [
        ("JSW Steel Ltd.", 70, "equity"),
        ("JSW Steel Ltd. (Covered Call)", -1, "other"),
        ("Reverse Repo (12/1/2026)", 20, "cash_equivalent"),
        ("TREPS", 5, "cash_equivalent"),
        ("Cash Margin - Derivatives", 4, "cash_equivalent"),
        ("Net Current Assets", 2, "cash_equivalent"),
    ]
