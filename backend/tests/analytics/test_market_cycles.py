import pandas as pd
import pytest

from analytics.market_cycles import market_moves


def _moves(values):
    return market_moves(pd.Series(values, index=pd.date_range("2024-01-01", periods=len(values), freq="D"), dtype=float))


def test_fall_runs_from_the_high_to_the_lowest_point():
    fall, rise = _moves([90, 100, 95, 84, 70, 80, 88, 110])
    assert (fall.rising, fall.start_date.day, fall.end_date.day) == (False, 2, 5)
    assert fall.change_pct == pytest.approx(-30)
    assert not fall.ongoing
    assert (rise.rising, rise.start_date.day, rise.end_date.day, rise.ongoing) == (True, 5, 8, True)
    assert rise.change_pct == pytest.approx((110 / 70 - 1) * 100)


def test_a_drop_under_15_percent_is_not_a_fall():
    assert _moves([90, 100, 86, 101]) == []


def test_a_drop_of_exactly_15_percent_is_a_fall():
    assert [m.rising for m in _moves([90, 100, 85])] == [False]


def test_a_bounce_inside_a_long_fall_does_not_split_it():
    # 70 -> 85 is +21%, below the 25% needed and under the old high of 100.
    fall, rise = _moves([90, 100, 70, 85, 50, 65])
    assert (fall.end_date.day, rise.start_date.day) == (5, 5)
    assert fall.change_pct == pytest.approx(-50)


def test_passing_the_old_high_ends_a_fall_even_without_a_25_percent_gain():
    fall, rise = _moves([90, 100, 84, 101])
    assert fall.end_date.day == 3
    assert rise.ongoing


def test_a_fall_still_running_is_measured_to_the_latest_date():
    (fall,) = _moves([90, 100, 80, 84])
    assert fall.ongoing
    assert fall.end_date.day == 4
    assert fall.change_pct == pytest.approx(-16)


def test_too_little_history_gives_nothing():
    assert _moves([]) == []
    assert _moves([100]) == []
