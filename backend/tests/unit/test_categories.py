import pytest

from app.core.categories import classify_category


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("Equity Scheme - Large Cap Fund", ("Equity", "Large Cap")),
        ("Equity Schemes - Large & Mid Cap Fund", ("Equity", "Large & Mid Cap")),
        ("Equity Schemes - ELSS- Tax Saver Fund", ("Equity", "ELSS (Tax Saver)")),
        ("ELSS", ("Equity", "ELSS (Tax Saver)")),
        ("Equity Scheme - Sectoral/ Thematic", ("Equity", "Sectoral & Thematic")),
        ("Equity Schemes - Thematic Fund", ("Equity", "Sectoral & Thematic")),
        ("Hybrid Scheme - Dynamic Asset Allocation or Balanced Advantage", ("Hybrid", "Balanced Advantage")),
        ("Hybrid Schemes - Arbitrage Fund", ("Hybrid", "Arbitrage")),
        ("Debt Scheme - Ultra Short Duration Fund", ("Debt", "Ultra Short Term")),
        ("Income/Debt Oriented Schemes - Ultra Short to Short Term Fund", ("Debt", "Ultra Short to Short Term")),
        ("Income/Debt Oriented Schemes - Medium to Long Term Fund", ("Debt", "Medium to Long Term")),
        ("Income/Debt Oriented Schemes - 10-year Constant Maturity Gilt Fund", ("Debt", "10-Year Gilt")),
        ("Income/Debt Oriented Schemes - Sectoral Fund", ("Debt", "Sectoral Debt")),
        ("Index Funds - Debt Funds", ("Index Funds & ETFs", "Debt Index")),
        ("Other Scheme - Index Funds", ("Index Funds & ETFs", "Other Index Funds")),
        ("Other Scheme - Other  ETFs", ("Index Funds & ETFs", "Other ETF")),
        ("Exchange Traded Funds (ETFs) - Gold ETF", ("Index Funds & ETFs", "Gold ETF")),
        ("Other Scheme - FoF Overseas", ("Fund of Funds", "Overseas")),
        ("Fund of Funds Scheme (Domestic) - Fund of Funds Scheme (Domestic)", ("Fund of Funds", "Domestic")),
        ("Solution Oriented Schemes ** - Retirement Fund", ("Retirement, Children & Life Cycle", "Retirement")),
        ("Children\u2019s Fund - Childrens' Fund", ("Retirement, Children & Life Cycle", "Children's")),
        ("Life Cycle Funds - Life Cycle Fund with Maturity of 30 Years", ("Retirement, Children & Life Cycle", "Life Cycle")),
        ("Income", ("Other", "Other")),
        # The sample data's shorter spellings.
        ("Equity - Flexi Cap", ("Equity", "Flexi Cap")),
        ("Debt - Short Duration", ("Debt", "Short Term")),
    ],
)
def test_classify_category(raw, expected):
    assert classify_category(raw) == expected
