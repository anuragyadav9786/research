"""Today's holdings put through a made-up fall."""
import pandas as pd
import pytest

from analytics.past_falls import replay_fall

START, END = pd.Timestamp("2020-01-01"), pd.Timestamp("2020-03-01")


def _line(points: dict) -> pd.Series:
    series = pd.Series({pd.Timestamp(d): float(v) for d, v in points.items()})
    return series.resample("D").interpolate()


SHARES = _line({"2019-06-01": 40, "2020-01-01": 50, "2020-03-01": 30, "2020-09-01": 50, "2021-01-01": 60})
STEADY = _line({"2019-06-01": 10, "2021-01-01": 10})


def test_scales_todays_value_by_each_funds_own_prices():
    result = replay_fall({"shares": (1000, SHARES), "steady": (500, STEADY)}, START, END)
    assert result.before == pytest.approx(1500)
    assert result.low == pytest.approx(1100)
    assert result.low_date == END
    assert result.counted == {"shares": pytest.approx(600), "steady": pytest.approx(500)}
    assert result.recovered_on == pd.Timestamp("2020-09-01")


def test_fund_that_started_during_the_fall_is_not_counted():
    late = _line({"2020-02-01": 10, "2021-01-01": 20})
    result = replay_fall({"shares": (1000, SHARES), "late": (200, late)}, START, END)
    assert result.not_counted == ["late"]
    assert result.before == pytest.approx(1000)
    assert replay_fall({"late": (200, late)}, START, END) is None


def test_fund_whose_prices_stop_during_the_fall_is_not_counted():
    stopped = _line({"2019-06-01": 10, "2020-02-01": 8})
    assert replay_fall({"stopped": (200, stopped)}, START, END) is None


def test_lowest_day_can_come_after_the_markets():
    slow = _line({"2019-06-01": 100, "2020-01-01": 100, "2020-03-01": 80, "2020-04-15": 60, "2021-01-01": 110})
    result = replay_fall({"slow": (1000, slow)}, START, END)
    assert result.low_date == pd.Timestamp("2020-04-15")
    assert result.low == pytest.approx(600)


def test_a_later_deeper_fall_is_not_mistaken_for_this_one():
    twice = _line({"2019-06-01": 100, "2020-01-01": 100, "2020-03-01": 70, "2020-08-01": 95, "2021-03-01": 40})
    result = replay_fall({"twice": (1000, twice)}, START, END, next_fall=pd.Timestamp("2020-08-01"))
    assert result.low_date == END
    assert result.recovered_on is None


def test_start_on_a_day_without_prices_uses_the_last_one_before():
    gappy = SHARES.drop(pd.date_range("2019-12-30", "2020-01-02"))
    result = replay_fall({"gappy": (1000, gappy)}, START, END)
    assert result.total.index[0] == START
    assert result.before == pytest.approx(1000)
