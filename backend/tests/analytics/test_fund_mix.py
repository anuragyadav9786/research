import pandas as pd
import pytest

from analytics.fund_mix import month_end_prices, month_start_prices


def daily(start: str, days: int, price: float = 100.0) -> pd.Series:
    return pd.Series(price, index=pd.bdate_range(start, periods=days))


def test_takes_the_first_price_of_each_month():
    prices = pd.Series([1.0, 2.0, 3.0, 4.0], index=pd.to_datetime(["2020-01-02", "2020-01-20", "2020-02-03", "2020-02-04"]))
    prices = prices + 100
    monthly = month_start_prices(prices)
    assert [str(m) for m in monthly.index] == ["2020-01", "2020-02"]
    assert monthly.tolist() == [101, 103]


def test_nothing_before_direct_plans_began():
    assert str(month_start_prices(daily("2012-11-01", 90)).index[0]) == "2013-01"


def test_a_fund_that_starts_late_in_a_month_begins_with_the_next():
    assert str(month_start_prices(daily("2020-01-15", 60)).index[0]) == "2020-02"


def test_one_wrong_price_is_dropped():
    prices = daily("2015-05-01", 60, 42.65)
    prices.loc["2015-06-01"] = 59.2
    monthly = month_start_prices(prices)
    assert str(monthly.index[0]) == "2015-05"
    assert set(monthly) == {42.65}


def test_starts_after_the_last_false_jump():
    prices = daily("2014-01-01", 300)
    prices.loc["2014-03-26":] = 78.0
    monthly = month_start_prices(prices)
    assert str(monthly.index[0]) == "2014-04"
    assert set(monthly) == {78.0}


def test_a_true_market_crash_is_kept():
    prices = daily("2020-01-01", 120)
    prices.loc["2020-03-23":] = 85.6
    assert str(month_start_prices(prices).index[0]) == "2020-01"


def test_starts_after_a_missing_month():
    prices = daily("2020-01-01", 200)
    prices = prices[(prices.index < "2020-03-10") | (prices.index > "2020-05-05")]
    assert str(month_start_prices(prices).index[0]) == "2020-05"


@pytest.mark.parametrize("prices", [pd.Series(dtype=float, index=pd.DatetimeIndex([])), daily("2020-01-20", 3)])
def test_no_usable_prices(prices):
    assert month_start_prices(prices).empty
    assert month_end_prices(prices).empty


def test_month_ends_take_the_last_price_and_leave_out_an_unfinished_month():
    prices = pd.Series(
        [101.0, 102.0, 103.0, 104.0, 105.0],
        index=pd.to_datetime(["2020-01-15", "2020-01-31", "2020-02-03", "2020-02-28", "2020-03-20"]),
    )
    ends = month_end_prices(prices)
    assert [str(m) for m in ends.index] == ["2020-01", "2020-02"]
    assert ends.tolist() == [102, 104]


def test_a_month_that_ends_on_a_weekend_is_finished():
    # 31 May 2020 was a Sunday, so the last price is from Friday the 29th.
    assert str(month_end_prices(daily("2020-04-01", 43)).index[-1]) == "2020-05"


def test_month_ends_start_after_a_false_jump_and_a_missing_month():
    jumped = daily("2014-01-01", 300)
    jumped.loc["2014-03-26":] = 78.0
    assert str(month_end_prices(jumped).index[0]) == "2014-03"
    assert set(month_end_prices(jumped)) == {78.0}

    missing = daily("2020-01-01", 200)
    missing = missing[(missing.index < "2020-03-10") | (missing.index > "2020-05-05")]
    assert str(month_end_prices(missing).index[0]) == "2020-05"
