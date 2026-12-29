"""Matches funds in a portfolio-disclosure file to this platform's funds.

Exact match after folding spelling differences that carry no meaning
(case, punctuation, "&"/"and", "FOF"/"Fund of Fund", "Nifty50"/"Nifty
50", "Smallcap"/"Small Cap", a fixed-term plan's "(3668 Days)", "formerly
known as ...", "The scheme has 1 segregated portfolio" and "Existing number
of segregated portfolios - 1" notes). There is deliberately no fuzzy
matching: "Gilt Apr 2028" and "Gilt Apr 2029" are nearly identical text
and different funds. Anything not matched to exactly one fund is held
back with a reason, never assigned to the closest name.
"""
from __future__ import annotations

import re
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date
from typing import Iterable, Mapping

from data_pipeline.normalization.common_disclosure_parser import ParsedDisclosure
from data_pipeline.normalization.disclosure_types import DisclosureScheme

__all__ = ["DisclosureMatch", "match_disclosures", "normalize_fund_name"]

_FORMER_NAME_RE = re.compile(
    r"[(\[]\s*(formerly|erst(while)?|earlier|previously|(the )?scheme has|existing number of segregated)\b.*",
    re.IGNORECASE | re.DOTALL,
)
_TENURE_RE = re.compile(r"\(?\s*\b\d+\s*days\b\s*\)?", re.IGNORECASE)
_MONTHS = {
    "january": "jan", "february": "feb", "march": "mar", "april": "apr", "june": "jun", "july": "jul",
    "august": "aug", "september": "sep", "sept": "sep", "october": "oct", "november": "nov", "december": "dec",
}


@dataclass
class DisclosureMatch:
    # (platform scheme id, that fund's holdings), safe to store.
    ready: list[tuple[int, DisclosureScheme]] = field(default_factory=list)
    # fund name as printed in the file -> why it needs a person to look.
    held_back: dict[str, list[str]] = field(default_factory=dict)
    # Platform funds this file said nothing about.
    missing: list[str] = field(default_factory=list)


def normalize_fund_name(name: str) -> str:
    text = _TENURE_RE.sub("", _FORMER_NAME_RE.sub("", name)).casefold().replace("&", " and ").replace("'", "").replace("’", "")
    text = re.sub(r"\bfunds? of funds?\b", "fof", text)
    text = re.sub(r"\bfof\s*\(\s*fof\s*\)", "fof", text)
    text = re.sub(r"\bbonds\b", "bond", text)
    text = re.sub(r"\b(large|mid|small|multi|flexi)\s*cap\b", r"\1 cap", text)
    # A 40:60 index mix, also printed "40 60", "40.60" and "4060".
    text = re.sub(
        r"(?<!\d)(\d\d)\s*[:. -]\s*(\d\d)(?!\d)", lambda m: m[1] + m[2] if int(m[1]) + int(m[2]) == 100 else m[0], text
    )
    text = re.sub(r"(?<=[a-z])(?=\d)|(?<=\d)(?=[a-z])", " ", text)
    words = re.sub(r"[^a-z0-9]+", " ", text).split()
    return " ".join(_MONTHS.get(word, word) for word in words)


def match_disclosures(
    disclosures: Iterable[ParsedDisclosure],
    scheme_names: Mapping[int, str],
    expected_date: date,
) -> DisclosureMatch:
    """`scheme_names` is one fund house's own {scheme id: name}, never the
    whole platform's, so a name cannot match another fund house's fund."""
    ids_by_name: dict[str, list[int]] = defaultdict(list)
    for scheme_id, name in scheme_names.items():
        ids_by_name[normalize_fund_name(name)].append(scheme_id)

    disclosures = list(disclosures)
    copies: dict[str, int] = defaultdict(int)
    for parsed in disclosures:
        copies[normalize_fund_name(parsed.scheme.scheme_name)] += 1

    result = DisclosureMatch()
    seen: set[int] = set()
    for parsed in disclosures:
        scheme = parsed.scheme
        key = normalize_fund_name(scheme.scheme_name)
        ids = ids_by_name.get(key, [])
        seen.update(ids)
        problems = list(parsed.problems)
        if scheme.as_of_date not in (expected_date, date.min):
            problems.append(f"dated {scheme.as_of_date}, expected {expected_date}")
        if copies[key] > 1:
            problems.append("appears more than once in the file")
        if not ids:
            problems.append("no fund with this name on the platform")
        elif len(ids) > 1:
            problems.append(f"{len(ids)} funds on the platform share this name")
        if problems:
            result.held_back.setdefault(scheme.scheme_name, []).extend(problems)
        else:
            result.ready.append((ids[0], scheme))
    result.missing = [name for scheme_id, name in scheme_names.items() if scheme_id not in seen]
    return result
