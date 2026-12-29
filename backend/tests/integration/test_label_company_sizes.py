"""Labelling held companies, against the real local Postgres database."""
from datetime import date

import pytest

from app.core.database import SessionLocal
from app.models.reference import Security
from data_pipeline.orchestration.label_company_sizes import label_companies
from data_pipeline.sources.amfi.company_sizes import CompanySizeList

SIZES = CompanySizeList(date(2026, 6, 30), {"INELCS101011": "large_cap", "INELCS201019": "mid_cap"})


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.rollback()
    session.query(Security).filter(Security.isin.like("%LCS%")).delete(synchronize_session=False)
    session.commit()
    session.close()


def _label(db, isin, instrument_type="equity", before=None):
    db.add(Security(isin=isin, name=isin, instrument_type=instrument_type, market_cap_category=before))
    db.flush()
    label_companies(db, SIZES)
    return db.query(Security.market_cap_category).filter(Security.isin == isin).scalar()


def test_company_on_the_list_is_labelled(db):
    assert _label(db, "INELCS101011") == "large_cap"


def test_split_that_changed_the_isin_keeps_the_company_size(db):
    assert _label(db, "INELCS201027") == "mid_cap"


def test_preference_shares_do_not_take_the_ordinary_shares_size(db):
    assert _label(db, "INELCS204013") is None


def test_company_no_longer_on_the_list_loses_its_label(db):
    assert _label(db, "INELCS901010", before="small_cap") is None


def test_bonds_and_other_countries_shares_are_left_alone(db):
    assert _label(db, "INELCS101012", instrument_type="debt") is None
    assert _label(db, "USLCS1010110", before="other") == "other"
