"""Groups AMFI's free-text category strings into the plain categories a
retail investor browses by.

AMFI spells one category several ways ("Equity Scheme - Large Cap Fund",
"Equity Schemes - Large Cap Fund", "ELSS"), so grouping is derived from the
raw string at read time. The stored value is left as AMFI published it.
"""
from __future__ import annotations

import re

EQUITY = "Equity"
HYBRID = "Hybrid"
DEBT = "Debt"
INDEX_ETF = "Index Funds & ETFs"
FOF = "Fund of Funds"
GOAL = "Retirement, Children & Life Cycle"
OTHER = "Other"

GROUP_ORDER = (EQUITY, HYBRID, DEBT, INDEX_ETF, FOF, GOAL, OTHER)

# (pattern, sub-category). Order matters: the first match wins, so the more
# specific phrase comes before the one it contains.
_SUBCATEGORIES: dict[str, tuple[tuple[str, str], ...]] = {
    EQUITY: (
        (r"large\s*(&|and)\s*mid", "Large & Mid Cap"),
        (r"large cap", "Large Cap"),
        (r"mid cap", "Mid Cap"),
        (r"small cap", "Small Cap"),
        (r"multi cap", "Multi Cap"),
        (r"flexi cap", "Flexi Cap"),
        (r"focused", "Focused"),
        (r"contra", "Contra"),
        (r"value", "Value"),
        (r"dividend yield", "Dividend Yield"),
        (r"elss|tax saver", "ELSS (Tax Saver)"),
        (r"sectoral|thematic", "Sectoral & Thematic"),
    ),
    HYBRID: (
        (r"aggressive", "Aggressive Hybrid"),
        (r"conservative", "Conservative Hybrid"),
        (r"balanced advantage|dynamic asset", "Balanced Advantage"),
        (r"balanced hybrid", "Balanced Hybrid"),
        (r"multi asset", "Multi Asset"),
        (r"arbitrage", "Arbitrage"),
        (r"equity savings", "Equity Savings"),
    ),
    DEBT: (
        (r"overnight", "Overnight"),
        (r"liquid", "Liquid"),
        (r"money market", "Money Market"),
        (r"ultra short to short", "Ultra Short to Short Term"),
        (r"ultra short", "Ultra Short Term"),
        (r"medium to long", "Medium to Long Term"),
        (r"medium", "Medium Term"),
        (r"short", "Short Term"),
        (r"10.?year", "10-Year Gilt"),
        (r"long", "Long Term"),
        (r"dynamic", "Dynamic"),
        (r"corporate bond", "Corporate Bond"),
        (r"banking and psu", "Banking & PSU"),
        (r"credit risk", "Credit Risk"),
        (r"gilt", "Gilt"),
        (r"float", "Floating Rate"),
        (r"fixed term", "Fixed Term Plans"),
        (r"sectoral", "Sectoral Debt"),
    ),
    INDEX_ETF: (
        (r"gold", "Gold ETF"),
        (r"silver", "Silver ETF"),
        (r"equity etf", "Equity ETF"),
        (r"debt etf", "Debt ETF"),
        (r"etf", "Other ETF"),
        (r"debt", "Debt Index"),
        (r"equity", "Equity Index"),
        (r"hybrid", "Hybrid Index"),
    ),
    FOF: (
        (r"overseas", "Overseas"),
        (r"domestic", "Domestic"),
    ),
    GOAL: (
        (r"retirement", "Retirement"),
        (r"children", "Children's"),
        (r"life cycle", "Life Cycle"),
    ),
}

_FALLBACK = {INDEX_ETF: "Other Index Funds"}


def _group_for(text: str) -> str:
    # Checked in this order because names overlap: "Index Funds - Debt
    # Funds" is an index fund, and a "Fund of Funds" may mention ETFs.
    if "fund of funds" in text or "fof" in text:
        return FOF
    if "index" in text or "etf" in text:
        return INDEX_ETF
    if any(word in text for word in ("retirement", "children", "life cycle")):
        return GOAL
    if "hybrid" in text:
        return HYBRID
    if "equity scheme" in text or text.startswith(("equity", "elss")):
        return EQUITY
    if "debt" in text:
        return DEBT
    return OTHER


def classify_category(raw: str) -> tuple[str, str]:
    """(group, sub-category) for one stored category string. Anything not
    recognised (e.g. AMFI's legacy "Income") lands in Other, never dropped."""
    text = " ".join(raw.lower().split())
    group = _group_for(text)
    for pattern, label in _SUBCATEGORIES.get(group, ()):
        if re.search(pattern, text):
            return group, label
    return group, _FALLBACK.get(group, "Other")
