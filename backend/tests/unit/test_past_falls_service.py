from datetime import date

import pandas as pd
import pytest

from app.services.market_pulse_service import MarketPeriod
from app.services.past_falls_service import MAX_POINTS, Holding, build_past_falls


def _line(points: dict) -> pd.Series:
    series = pd.Series({pd.Timestamp(d): float(v) for d, v in points.items()})
    return series.resample("D").interpolate()


def _period(kind: str, start: date, end: date | None) -> MarketPeriod:
    return MarketPeriod(1, kind, kind, start, end, -20.0, end or date(2025, 6, 1))


PERIODS = [
    _period("bear", date(2015, 3, 2), date(2016, 3, 1)),
    _period("bull", date(2016, 3, 1), date(2018, 9, 3)),
    _period("correction", date(2018, 9, 3), date(2018, 10, 26)),
    _period("bear", date(2020, 1, 17), date(2020, 3, 23)),
    _period("correction", date(2021, 10, 18), date(2022, 6, 20)),
    _period("bear", date(2025, 3, 3), None),
]
OLD = Holding(1, "Old Fund", "INF1", 1000, _line({"2014-01-01": 100, "2020-01-17": 200, "2020-03-23": 120, "2021-01-01": 210, "2025-06-01": 220}))
NEW = Holding(2, "New Fund", "INF2", 500, _line({"2021-01-01": 10, "2021-10-18": 20, "2022-06-20": 15, "2025-06-01": 30}))


def test_keeps_the_last_three_finished_falls_oldest_first():
    falls = build_past_falls([OLD, NEW], PERIODS)
    assert [f["market_start_date"].year for f in falls] == [2018, 2020, 2021]


def test_figures_and_funds_left_out():
    fall_2020, fall_2021 = build_past_falls([OLD, NEW], PERIODS)[1:]
    assert fall_2020["value_before"] == 1000
    assert fall_2020["value_low"] == pytest.approx(600)
    assert [f["isin"] for f in fall_2020["not_counted"]] == ["INF2"]
    assert fall_2021["not_counted"] == []
    assert fall_2021["funds"][0]["isin"] == "INF2"  # biggest loss first
    assert len(fall_2020["points"]) <= MAX_POINTS + 3
    days = [p["date"] for p in fall_2020["points"]]
    assert fall_2020["low_date"] in days and fall_2020["recovered_on"] in days


def test_no_falls_without_prices_or_holdings():
    assert build_past_falls([], PERIODS) == []
    assert [f["market_start_date"].year for f in build_past_falls([NEW], PERIODS)] == [2021]
