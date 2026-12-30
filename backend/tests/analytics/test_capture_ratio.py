import numpy as np
import pandas as pd
import pytest

from analytics.capture_ratio import downside_capture, months_ahead, upside_capture

# Fourteen months, so the first (which has no month before it) leaves 13.
MONTHS = pd.period_range("2023-01", periods=14, freq="M")
BENCH_MONTHLY = [0.05, -0.03, 0.02, -0.01, 0.04, 0.01, -0.06, 0.03, 0.02, -0.02, 0.01, 0.05, -0.04]
FUND_MONTHLY = [0.06, -0.02, 0.01, -0.015, 0.05, 0.01, -0.03, 0.02, 0.03, 0.01, 0.00, 0.04, -0.05]


def _levels(monthly_returns: list[float], months: pd.PeriodIndex = MONTHS) -> pd.Series:
    """Month-end price levels that produce exactly these monthly returns."""
    return pd.Series(100 * np.cumprod([1.0, *(1 + r for r in monthly_returns)]), index=months.end_time.normalize())


def test_upside_and_downside_capture_hand_computed():
    fund, benchmark = _levels(FUND_MONTHLY), _levels(BENCH_MONTHLY)

    # 8 months up: indices 0, 2, 4, 5, 7, 8, 10, 11
    bench_up = (1.05 * 1.02 * 1.04 * 1.01 * 1.03 * 1.02 * 1.01 * 1.05) ** (1 / 8) - 1
    fund_up = (1.06 * 1.01 * 1.05 * 1.01 * 1.02 * 1.03 * 1.00 * 1.04) ** (1 / 8) - 1
    # 5 months down: indices 1, 3, 6, 9, 12
    bench_down = (0.97 * 0.99 * 0.94 * 0.98 * 0.96) ** (1 / 5) - 1
    fund_down = (0.98 * 0.985 * 0.97 * 1.01 * 0.95) ** (1 / 5) - 1

    assert upside_capture(fund, benchmark) == pytest.approx(fund_up / bench_up * 100)
    assert downside_capture(fund, benchmark) == pytest.approx(fund_down / bench_down * 100)


def _daily_levels(years: int, share_of_moves: float) -> tuple[pd.Series, pd.Series]:
    dates = pd.bdate_range("2005-01-03", periods=252 * years)
    moves = np.random.default_rng(7).normal(0.0005, 0.011, len(dates))
    benchmark = pd.Series(100 * np.cumprod(1 + moves), index=dates)
    return pd.Series(100 * np.cumprod(1 + share_of_moves * moves), index=dates), benchmark


@pytest.mark.parametrize("years", [2, 5, 13, 20])
@pytest.mark.parametrize("share", [0.5, 1.0, 1.4])
def test_long_history_does_not_push_capture_towards_a_fixed_value(years, share):
    """The live-site fault: compounding every falling day over 13 years made
    a fund that falls half as much as the market read 99.8%."""
    fund, benchmark = _daily_levels(years, share)
    assert downside_capture(fund, benchmark) == pytest.approx(share * 100, abs=5)
    assert upside_capture(fund, benchmark) == pytest.approx(share * 100, abs=5)


def test_a_month_in_progress_is_left_out():
    fund, benchmark = _levels(FUND_MONTHLY), _levels(BENCH_MONTHLY)
    crash = pd.Series([fund.iloc[-1] * 0.5], index=[pd.Timestamp("2024-03-12")])
    dip = pd.Series([benchmark.iloc[-1] * 0.99], index=[pd.Timestamp("2024-03-12")])
    assert downside_capture(pd.concat([fund, crash]), pd.concat([benchmark, dip])) == pytest.approx(
        downside_capture(fund, benchmark)
    )


def test_a_gap_in_prices_is_not_counted_as_one_month():
    months = pd.period_range("2020-01", periods=31, freq="M")
    bench_returns = [0.02, -0.02] * 15
    fund_returns = [0.02, -0.01] * 15
    # The fund halves somewhere inside the gap; no single month can own that.
    fund_returns[15] = -0.5
    fund, benchmark = _levels(fund_returns, months), _levels(bench_returns, months)
    gap = months.end_time.normalize()[14:18]
    assert downside_capture(fund.drop(gap), benchmark) == pytest.approx(50.0)


def test_only_dates_present_in_both_series_are_used():
    fund, benchmark = _levels(FUND_MONTHLY), _levels(BENCH_MONTHLY)
    older = pd.Series([400.0, 90.0], index=pd.to_datetime(["2022-11-30", "2022-12-30"]))
    assert downside_capture(fund, pd.concat([older, benchmark])) == pytest.approx(downside_capture(fund, benchmark))


def test_capture_ratio_none_when_no_matching_months():
    rising = _levels([0.01] * 13)
    assert downside_capture(rising, rising) is None
    assert upside_capture(rising, rising) == pytest.approx(100.0)


def test_capture_ratio_none_with_less_than_a_year():
    fund, benchmark = _levels(FUND_MONTHLY), _levels(BENCH_MONTHLY)
    assert downside_capture(fund.iloc[:12], benchmark.iloc[:12]) is None  # 11 monthly returns
    assert downside_capture(fund.iloc[:13], benchmark.iloc[:13]) is not None  # 12


def test_capture_ratio_none_without_overlap():
    empty = pd.Series(dtype=float, index=pd.DatetimeIndex([]))
    assert upside_capture(_levels(FUND_MONTHLY), empty) is None


def test_months_ahead_hand_counted():
    fund = [*FUND_MONTHLY]
    fund[5] = 0.009  # was equal to the benchmark's month
    # Up months: ahead at 0, 4 and 8. Down months: ahead at 1, 6 and 9.
    assert months_ahead(_levels(fund), _levels(BENCH_MONTHLY)) == {
        "up_months": 8, "up_months_ahead": 3, "down_months": 5, "down_months_ahead": 3,
    }


def test_months_ahead_leaves_out_flat_months_and_short_histories():
    flat = _levels([0.0, *BENCH_MONTHLY[1:]])
    assert months_ahead(_levels(FUND_MONTHLY), flat)["up_months"] == 7
    short = MONTHS[:12]
    assert months_ahead(_levels(FUND_MONTHLY[:11], short), _levels(BENCH_MONTHLY[:11], short)) is None
