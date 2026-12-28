from datetime import date

from pydantic import BaseModel


class FundHouse(BaseModel):
    id: int
    name: str
    fund_count: int


class ReadyFund(BaseModel):
    scheme_id: int
    name: str
    holdings_count: int
    total_value_rupees: float
    # Holdings for this fund and month are already stored; saving replaces them.
    replaces_saved: bool


class HeldBackFund(BaseModel):
    name: str
    reasons: list[str]


class UnreadableFile(BaseModel):
    file_name: str
    reason: str


class HoldingsCheckResponse(BaseModel):
    fund_house: str
    as_of_date: date
    ready: list[ReadyFund]
    held_back: list[HeldBackFund]
    missing: list[str]
    unreadable_files: list[UnreadableFile]
    # Identifies exactly what `ready` would store; /save requires it back.
    fingerprint: str


class HoldingsSaveResponse(BaseModel):
    fund_house: str
    as_of_date: date
    funds_saved: int
    holdings_saved: int
