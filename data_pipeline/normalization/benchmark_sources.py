"""Benchmarks for schemes AMFI's performance report does not cover.

AMFI stays the authority: these are applied only to a scheme that has no
benchmark yet, and a later AMFI disclosure replaces them (see
benchmark_catalogue_sync.py). Never add an entry without a source.
"""
from __future__ import annotations

# Our scheme name -> AMFI's spelling of the same scheme, where the two differ
# by more than punctuation. Listed one by one: fuzzy matching pairs unrelated funds.
AMFI_NAME_ALIASES: dict[str, str] = {
    "Tata India Pharma & Healthcare Fund": "Tata India Pharma & Heathcare Fund",
    "LIC MF ELSS Tax Saver Fund": "LIC MF ELSS Tax Saver",
    "UTI Nifty 1D Rate Liquid ETF - Growth": "UTI Nifty 1D Rate Liquid ETF",
    "Bajaj Finserv Balanced Advantage Fund": "Bajaj Finserv Balanced Advantage",
    "Motilal Oswal Balanced Advantage Fund": "Motilal Oswal Balance Advantage Fund",
    "Baroda BNP Paribas Multi Asset Fund": "Baroda BNP Paribas Multi Asset Allocation Fund",
    "Canara Robeco Medium To Long Term Fund": "Canara Robeco Medium to Long Term Fund Plan",
    "Aditya Birla Sun Life US Treasury 1-3 Year Bond ETFs Passive FOF": "Aditya Birla Sun Life US Treasury 1-3 Year Bonds ETFs Passive FOF",
    "Aditya Birla Sun Life US Treasury 3-10 Year Bond ETFs Passive FOF": "Aditya Birla Sun Life US Treasury 3-10 Year Bonds ETFs Passive FOF",
    "Kotak CRISIL-IBX Financial Services 9 to 12 Months Debt Index Fund": "Kotak CRISIL-IBX Financial Services 9-12 Months Debt Index Fund",
    "Motilal Oswal Nifty 500 Index Fund": "Motilal Oswal Nifty 500 Index Fund (MOFNIFTY500)",
    "Motilal Oswal S&P 500 Index Fund": "Motilal Oswal S&P 500 Index Fund (MOFSP500)",
    "Tata Nifty SDL Plus AAA PSU Bond Dec 2027 60 40 Index Fund": "Tata Nifty SDL Plus AAA PSU Bond Dec 60: 40 Index Fund",
}

# Our scheme name -> (benchmark, fund house or scheme document it was read from).
DOCUMENTED_BENCHMARKS: dict[str, tuple[str, str]] = {
    "Mirae Asset Contra Fund": (
        "Nifty 500 TRI",
        "https://www.miraeassetmf.co.in/docs/default-source/application-form-kim/2-kim_mirae-asset-contra-fund.pdf",
    ),
    "WhiteOak Capital Contra Fund": (
        "BSE 500 TRI",
        "https://portal.amfiindia.com/spages/14629.pdf",
    ),
    "Bandhan Contra Fund": (
        "BSE 500 TRI",
        "https://storage.googleapis.com/nonprod-static-assets-121to59kaawfgfi7bol/2026/08/f852422c-kim-bandhan-contra-fund.pdf",
    ),
    "Bajaj Finserv Business Cycle Fund": (
        "BSE 500 TRI",
        "https://portal.amfiindia.com/spages/14599.pdf",
    ),
    "Kotak Gilt Fund": (
        "Nifty All Duration G-Sec Index",
        "https://www.kotakmf.com/mutual-funds/debt-funds/kotak-gilt-fund/dir-g",
    ),
    "Quant Liquid Fund": (
        "CRISIL Liquid Debt A-I Index",
        "https://www.quantmutual.com/equity/liquid-fund",
    ),
    "Bandhan Money Market Fund": (
        "NIFTY Money Market Index A-I",
        "https://storage.googleapis.com/nonprod-static-assets-121to59kaawfgfi7bol/2025/12/2b30940b-sid-bandhan-money-market-fund.pdf",
    ),
    "Baroda BNP Paribas Balanced Advantage Fund": (
        "NIFTY 50 Hybrid Composite debt 50:50 Index",
        "https://www.barodabnpparibasmf.in/efactsheet/Sep2026/Innerpages/Balanced-Advantage-Fund.html",
    ),
    "TRUSTMF BALANCED ADVANTAGE FUND": (
        "CRISIL Hybrid 50+50 - Moderate Index",
        "https://portal.amfiindia.com/spages/14641.pdf",
    ),
    "Samco Equity Savings Fund": (
        "Nifty Equity Savings TRI",
        "https://www.samcomf.com/amc-document-download/KIM_SamcoEquitySavingsFund_1790676321.pdf",
    ),
    "Invesco India Financial Services Debt Fund": (
        "CRISIL Financial Services Short Term Debt Index",
        "https://www.invescomutualfund.com/docs/default-source/qick-form-pdf/kim-invesco-india-financial-services-debt-fund.pdf",
    ),
    "quant Diversified Equity All Cap Active FOF": (
        "Nifty 500 TRI",
        "https://portal.amfiindia.com/spages/14649.pdf",
    ),
    "quant Silver ETF FOF": (
        "Domestic Price of Physical Silver",
        "https://www.quantmutual.com/Admin/SIDPdf/SID_quant_Silver_ETF_FOF.pdf",
    ),
    "SBI BSE India Defence ETF FOF": (
        "BSE India Defence TRI",
        "https://portal.amfiindia.com/spages/14627.pdf",
    ),
    "Tata Multi Sector Passive FOF": (
        "Nifty 500 TRI",
        "https://www.tatamutualfund.com/system/files/2026-10/Tata%20Factsheet%20-%20September%202026.pdf",
    ),
    "Motilal Oswal Asset Allocation Fund of Fund- Conservative": (
        "30% Nifty 500 TRI + 10% S&P 500 TRI (INR) + 10% Domestic Price of Gold + 50% Nifty 5 Yr Benchmark G-Sec Index",
        "https://www.motilaloswalmf.com/mutual-funds/motilal-oswal-asset-allocation-passive-fund-of-fund-conservative",
    ),
    "Aditya Birla Sun Life Global Excellence Equity Fund Of Fund": (
        "MSCI World Index TRI",
        "https://mutualfund.adityabirlacapital.com/-/media/bsl/files/resources/forms/sid----scheme-information-documents/sid---absl-global-exellence-equity-fund-of-fund---301124.pdf",
    ),
    "Aditya Birla Sun Life Global Emerging Opportunities Fund": (
        "MSCI ACWI TRI",
        "https://mutualfund.adityabirlacapital.com/-/media/bsl/files/resources/forms/sid----scheme-information-documents/sid---absl-global-emerging-opportunities-fund-30525v.pdf",
    ),
    "DSP Global Innovation Overseas Equity Omni FoF": (
        "MSCI ACWI Net Total Return",
        "https://www.dspim.com/media/pages/downloads/cd0c02fdb5-1764350874/kim-dsp-global-innovation-overseas-equity-omni-fof-nov25.pdf",
    ),
    "Kotak Global Innovation Overseas Equity Active FOF": (
        "MSCI All Country World Index TRI",
        "https://www.kotakmf.com/factsheet/feb_2026/kotak/GLOBAL-INNOVATION-FOF.html",
    ),
    "Zerodha Life Cycle Fund 2031": (
        "35% Nifty 200 TRI + 5% Gold + 5% Silver + 55% CRISIL 10 Year Gilt Index",
        "https://portal.amfiindia.com/spages/14563.pdf",
    ),
    "Zerodha Life Cycle Fund 2036": (
        "50% Nifty 200 TRI + 5% Gold + 5% Silver + 40% CRISIL 10 Year Gilt Index",
        "https://portal.amfiindia.com/spages/14497.pdf",
    ),
    "Zerodha Life Cycle Fund 2041": (
        "65% Nifty 200 TRI + 5% Gold + 5% Silver + 25% CRISIL 10 Year Gilt Index",
        "https://portal.amfiindia.com/spages/14498.pdf",
    ),
    "Mirae Asset Life Cycle Fund 2056": (
        "65% Nifty 500 TRI + 25% Nifty Short Duration Debt Index + 7.5% Gold + 2.5% Silver",
        "https://www.miraeassetmf.co.in/mutual-fund-scheme/equity-fund/mirae-asset-life-cycle-fund-2056",
    ),
}

# Index funds and ETFs that name the index they track.
NAMED_INDEX_BENCHMARKS: dict[str, str] = {
    "Motilal Oswal Nifty 10 yr Benchmark G-Sec ETF": "Nifty 10 yr Benchmark G-Sec Index",
    "Edelweiss Nifty Energy ETF": "Nifty Energy TRI",
    "Motilal Oswal Nifty Private Bank ETF": "Nifty Private Bank TRI",
    "Motilal Oswal Nifty PSU Bank ETF": "Nifty PSU Bank TRI",
    "Motilal Oswal Nifty REITS & Realty ETF": "Nifty REITs & Realty TRI",
    "Motilal Oswal Nifty500 Growth 50 ETF": "Nifty500 Growth 50 TRI",
    "Nippon India Nifty India Defence ETF": "Nifty India Defence TRI",
    "Nippon India Nifty India Defence Index Fund": "Nifty India Defence TRI",
    "UTI - BSE Sensex Next 50 Exchange Traded Fund": "BSE Sensex Next 50 TRI",
    "UTI Nifty Midcap 150 Exchange Traded Fund": "Nifty Midcap 150 TRI",
    "Zerodha BSE TOP 10 BANKS ETF": "BSE Top 10 Banks TRI",
    "Aditya Birla Sun Life BSE Total Market Index Fund": "BSE Total Market TRI",
    "Axis Nifty LargeMidcap 250 Index Fund": "Nifty LargeMidcap 250 TRI",
    "Bandhan Nifty Commodities Index Fund": "Nifty Commodities TRI",
    "Invesco India Nifty Metal Index Fund": "Nifty Metal TRI",
    "Kotak Nifty Pharma Index Fund": "Nifty Pharma TRI",
    "quant Nifty Next 50 Index Fund": "Nifty Next 50 TRI",
    "Tata BSE Multicap Consumption 50:30:20 Index Fund": "BSE Multicap Consumption 50:30:20 TRI",
    "Axis CRISIL-IBX AAA Bond NBFC - Jun 2027 Index Fund": "CRISIL-IBX AAA NBFC Index - Jun 2027",
    "DSP CRISIL-IBX Financial Services 9 to 12 Months Debt Index Fund": "CRISIL-IBX Financial Services 9-12 Months Debt Index",
    "JioBlackRock CRISIL-IBX AAA Financial Services Index - Sep 2027 Fund": "CRISIL-IBX AAA Financial Services Index - Sep 2027",
    "JioBlackRock CRISIL-IBX AAA NBFC Index - Jun 2027 Fund": "CRISIL-IBX AAA NBFC Index - Jun 2027",
    "Nippon India CRISIL-IBX SDL- June 2037 Index Fund": "CRISIL-IBX SDL Index - June 2037",
    "Tata CRISIL-IBX Financial Services 3-6 Months Debt Index Fund": "CRISIL-IBX Financial Services 3-6 Months Debt Index",
    "BANDHAN CRISIL IBX 90:10 SDL PLUS GILT - NOV 2026 INDEX FUND": "CRISIL IBX 90:10 SDL Plus Gilt Index - Nov 2026",
    "Tata Nifty G-Sec Dec 2026 Index Fund": "Nifty G-Sec Dec 2026 Index",
}
