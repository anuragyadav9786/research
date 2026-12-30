// Substrings of real AMFI-style category text (e.g. "Equity Scheme -
// Large Cap Fund", "Equity Schemes - Large Cap Fund" — AMCs don't agree on
// "Scheme" vs "Schemes"), matched via /research's category filter (a
// case-insensitive substring match, not exact — see fund_repository.py) so
// a single fixed label like "Large Cap" still works across every AMC's own
// wording. Used by the command bar's category
// shortcut.
export const FUND_CATEGORIES = ["Large Cap", "Flexi Cap", "Mid Cap", "Small Cap", "Debt"];

/** Fees on the fund list are shown in rupees on this much money. */
export const EXAMPLE_AMOUNT = 10000;

/** The list of funds that grew most. Change the name here and it changes on
 * the page, in its browser title and on the home page. */
export const HIGHEST_RETURNS = { name: "Highest past returns", href: "/research/highest-returns" } as const;
