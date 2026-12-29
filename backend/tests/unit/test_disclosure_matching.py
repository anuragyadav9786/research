from datetime import date

import pytest

from data_pipeline.normalization.common_disclosure_parser import ParsedDisclosure
from data_pipeline.normalization.disclosure_matching import match_disclosures, normalize_fund_name
from data_pipeline.normalization.disclosure_types import DisclosureScheme

NOV = date(2026, 11, 30)


def _parsed(name: str, as_of: date = NOV, problems: list[str] | None = None) -> ParsedDisclosure:
    return ParsedDisclosure(DisclosureScheme("X", name, as_of), problems or [])


# Real pairs: the November 2026 file's name, then the platform's.
@pytest.mark.parametrize(
    ("in_file", "on_platform"),
    [
        ("SBI Smallcap Fund", "SBI SMALL CAP FUND"),
        ("SBI Fixed Maturity Plan (FMP)- Series 1", "SBI Fixed Maturity Plan (FMP) - Series 1 (3668 Days)"),
        ("ADITYA BIRLA SUN LIFE CRISIL IBX GILT APR 2033 INDEX FUND",
         "Aditya Birla Sun Life Crisil IBX Gilt April 2033 Index Fund"),
        ("Bandhan Income Plus Arbitrage Active Fund of Funds", "Bandhan Income Plus Arbitrage Active FOF"),
        ("SBI Medium Term Fund (Erstwhile known as SBI Magnum Medium Duration Fund)", "SBI MEDIUM TERM FUND"),
        ("HDFC Nifty 50 Equal Weight Index Fund", "HDFC NIFTY50 Equal Weight Index Fund"),
        ("TATA SHORT TERM FUND (The scheme has 1 segregated portfolio which was created under Corporate Bond Fund )",
         "Tata Short Term Fund"),
        ("ICICI Prudential Nifty PSU Bond Plus SDL Sep 2027 4060 Index Fund",
         "ICICI Prudential Nifty PSU Bond Plus SDL Sep 2027 40:60 Index Fund"),
        ("Axis CRISIL IBX50:50 Gilt Plus SDL June 2028 Index Fund",
         "Axis CRISIL IBX 50:50 Gilt Plus SDL June 2028 Index Fund"),
        ("HDFC NIFTY SDL Plus G-Sec Jun 2027 40.60 Index Fund", "HDFC NIFTY SDL Plus G-Sec Jun 2027 40:60 Index Fund"),
        ("Kotak Fixed Maturity Plan Series 336 125 Days", "Kotak Fixed Maturity Plan Series 336"),
        ("Kotak Short Term Fund (Erst with known as Kotak Bond Short Term Fund)", "Kotak Short Term Fund"),
        ("NIPPON INDIA EQUITY SAVINGS FUND",
         "Nippon India Equity Savings Fund (Existing number of Segregated Portfolios - 2)"),
        ("Nippon India Silver ETF Fund of Fund (FOF)", "Nippon India Silver ETF FOF"),
    ],
)
def test_spelling_differences_match(in_file, on_platform):
    assert normalize_fund_name(in_file) == normalize_fund_name(on_platform)


@pytest.mark.parametrize(
    ("one", "other"),
    [
        ("Test Gilt Apr 2028 Index Fund", "Test Gilt Apr 2029 Index Fund"),
        ("Test Gold ETF", "Test Gold ETF FOF"),
        ("Test Nifty 50 Index Fund", "Test Nifty 500 Index Fund"),
        ("Test Fixed Maturity Plan - Series 5 (90 Days)", "Test Fixed Maturity Plan - Series 50 (90 Days)"),
    ],
)
def test_different_funds_stay_different(one, other):
    assert normalize_fund_name(one) != normalize_fund_name(other)


def test_only_clean_unambiguous_funds_are_ready():
    match = match_disclosures(
        [
            _parsed("Test Large Cap Fund"),
            _parsed("Test Gilt Fund", problems=["weights add up to 60.00%, not 100%"]),
            _parsed("Test Liquid Fund", as_of=date(2026, 10, 31)),
            _parsed("Test Money Market Fund"),
            _parsed("Test Unknown Fund"),
        ],
        {
            1: "Test Largecap Fund", 2: "Test Gilt Fund", 3: "Test Liquid Fund",
            4: "Test Money  Market Fund", 5: "Test Money Market Fund", 6: "Test Closed Fund",
        },
        NOV,
    )
    assert [scheme_id for scheme_id, _ in match.ready] == [1]
    assert match.held_back == {
        "Test Gilt Fund": ["weights add up to 60.00%, not 100%"],
        "Test Liquid Fund": ["dated 2026-10-31, expected 2026-11-30"],
        "Test Money Market Fund": ["2 funds on the platform share this name"],
        "Test Unknown Fund": ["no fund with this name on the platform"],
    }
    assert match.missing == ["Test Closed Fund"]


def test_a_fund_printed_twice_is_held_back():
    match = match_disclosures([_parsed("Test Gilt Fund"), _parsed("TEST GILT FUND")], {1: "Test Gilt Fund"}, NOV)
    assert match.ready == []
    assert len(match.held_back) == 2
