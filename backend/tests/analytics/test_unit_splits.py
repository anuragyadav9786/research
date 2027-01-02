import pandas as pd
import pytest

from analytics.unit_splits import in_todays_units, is_believable, split_factor


def test_one_unit_becoming_ten_is_found():
    # UTI Liquid Fund, 19 and 20 June 2026.
    assert split_factor(pd.Series([4588.5, 4589.1243, 458.9915, 459.06])) == pytest.approx(0.1)


def test_ten_units_becoming_one_is_found():
    # ICICI Prudential Overnight Fund, August 2022.
    assert split_factor(pd.Series([116.45, 116.47, 1164.89, 1165.1])) == pytest.approx(10.0)


def test_two_splits_are_multiplied_together():
    assert split_factor(pd.Series([1000.0, 100.0, 101.0, 10.1])) == pytest.approx(0.01)


def test_ordinary_days_and_big_falls_are_not_splits():
    assert split_factor(pd.Series([100.0, 101.0, 60.0, 59.0])) == 1.0


def test_a_jump_that_is_not_a_clean_split_is_left_alone():
    # A seventh of the price: something happened, but not a split we know.
    assert split_factor(pd.Series([700.0, 100.0])) == 1.0


def test_a_wrong_price_that_corrects_itself_cancels_out():
    assert split_factor(pd.Series([100.0, 10.0, 100.0])) == pytest.approx(1.0)


def test_too_few_prices_means_no_split():
    assert split_factor(pd.Series([], dtype=float)) == 1.0
    assert split_factor(pd.Series([5.0])) == 1.0


def test_what_counts_as_believable():
    assert is_believable(1.07)
    assert is_believable(4.9)
    assert not is_believable(0.1222)
    assert not is_believable(13.287)


def test_prices_before_a_split_are_put_in_todays_units():
    prices = pd.Series([4000.0, 4589.1243, 458.9915, 470.0])
    adjusted = in_todays_units(prices)
    assert adjusted.tolist() == pytest.approx([400.0, 458.91243, 458.9915, 470.0])
    assert prices.iloc[0] == 4000.0  # the published prices are left as they were


def test_prices_without_a_split_stay_exactly_the_same():
    prices = pd.Series([100.0, 101.0, 60.0])
    assert in_todays_units(prices).equals(prices)
    assert in_todays_units(pd.Series(dtype=float)).empty
