import io
from datetime import date

import openpyxl
import pytest

from data_pipeline.sources.amfi.company_sizes import CompanySizeListError, newest_list_url, parse_company_sizes


def _list(large=100, mid=150, small=1000, title="Average Market Capitalization during the six months ended 30 June 2026"):
    book = openpyxl.Workbook()
    book.active.append([title])
    book.active.append(["Sr. No.", "Company name", "ISIN", "Categorization as per SEBI Circular dated Oct 6, 2017"])
    names = ["Large Cap"] * large + ["Mid Cap"] * mid + ["Small Cap"] * small
    for i, name in enumerate(names):
        book.active.append([i + 1, f"Company {i}", f"INE{i:04d}01010", name])
    file = io.BytesIO()
    book.save(file)
    return file.getvalue()


def test_newest_list_is_chosen_by_date_not_by_place_on_the_page():
    page = """
      <a href="https://portal.amfiindia.com/spages/AverageMarketCapitalization30Jun2026.pdf">
      <a href="/Themes/downloads/AverageMarketCapitalization30Jun2025.xlsx">
      <a href="https://portal.amfiindia.com/spages/AverageMarketCapitalization30Jun2026.xlsx">
      <a href="/Themes/downloads/AverageMarketCapitalization31Dec2025.xlsx">
      <a href="/uploads/Average_Market_Capitalization_30_Jun2024_2a1ab4c1d8.xlsx">
    """
    assert newest_list_url(page) == "https://portal.amfiindia.com/spages/AverageMarketCapitalization30Jun2026.xlsx"


def test_page_without_a_list_is_an_error():
    with pytest.raises(CompanySizeListError):
        newest_list_url("<a href='/holidays.xlsx'>")


def test_reads_date_and_categories():
    sizes = parse_company_sizes(_list())
    assert sizes.period_end == date(2026, 6, 30)
    assert sizes.category_by_isin["INE000001010"] == "large_cap"
    assert sizes.category_by_isin["INE010001010"] == "mid_cap"
    assert sizes.category_by_isin["INE025001010"] == "small_cap"


@pytest.mark.parametrize("wrong", [{"large": 99}, {"mid": 0}, {"small": 3}, {"title": "Some other table"}])
def test_a_list_that_does_not_look_right_is_refused(wrong):
    with pytest.raises(CompanySizeListError):
        parse_company_sizes(_list(**wrong))
