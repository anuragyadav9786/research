import type { HoldingItem, PortfolioResponse } from "@/types/portfolio";

/** Plain names for the kinds of investment a fund can hold. */
const KINDS: Record<string, string> = {
  equity: "Company shares",
  foreign_security: "Foreign investments",
  debt: "Lending",
  securitised_debt: "Lending",
  government_security: "Lending",
  money_market: "Lending",
  mutual_fund_unit: "Other funds",
  reit_invit: "Property and infrastructure",
  cash_equivalent: "Cash and overnight lending",
};

const CONTRACT_NAME = /\b(futures?|options?|swaps?)\b/i;

/** Below this share a kind is too small to be worth a line. */
const SMALLEST_SHARE_PCT = 0.5;

export interface KindShare {
  label: string;
  pct: number;
}

/** True when the fund holds contracts that offset part of its shares, which
 * fund houses list as a negative weight. */
export function offsetsItsShares(portfolio: PortfolioResponse): boolean {
  return portfolio.instrument_type_allocation.some((s) => s.label === "other" && s.weight_pct < -1);
}

/** How the fund's money is split, biggest first. */
export function kindsOfInvestment(portfolio: PortfolioResponse): KindShare[] {
  const totals = new Map<string, number>();
  for (const { label, weight_pct } of portfolio.instrument_type_allocation) {
    // Offsetting contracts are listed as a minus, with the same amount added
    // to cash. Taking them off cash leaves the cash the fund really has.
    const kind = KINDS[weight_pct < 0 ? "cash_equivalent" : label] ?? "Other";
    totals.set(kind, (totals.get(kind) ?? 0) + weight_pct);
  }
  return [...totals]
    .map(([label, pct]) => ({ label, pct }))
    .filter((kind) => kind.pct >= SMALLEST_SHARE_PCT)
    .sort((a, b) => b.pct - a.pct);
}

/** The biggest holdings that are investments, not spare cash or contracts. */
export function biggestInvestments(portfolio: PortfolioResponse, count: number): HoldingItem[] {
  return portfolio.top_holdings
    .filter(
      (h) =>
        h.weight_pct > 0 &&
        h.instrument_type !== "cash_equivalent" &&
        !(h.instrument_type === "other" && CONTRACT_NAME.test(h.security_name)),
    )
    .slice(0, count);
}

/** Drops the footnote marks (**, #, $) fund houses put after a name. */
export function plainHoldingName(name: string): string {
  return name.replace(/[\s*#$@^~]+$/, "").replace(/\s{2,}/g, " ");
}

/** The industries most of a share fund's money is in. Empty for funds that
 * are not mainly shares, where industries say little. */
export function biggestIndustries(portfolio: PortfolioResponse, count: number): KindShare[] {
  const shares = portfolio.instrument_type_allocation.find((s) => s.label === "equity")?.weight_pct ?? 0;
  if (shares < 50) return [];
  return portfolio.sector_allocation
    .filter((s) => s.label !== "unclassified" && s.weight_pct >= 1)
    .slice(0, count)
    .map((s) => ({ label: s.label.replace(/\s+-\s+/g, " "), pct: s.weight_pct }));
}

/** How much of the fund's money is in large, mid and small companies, in that
 * order. Empty when hardly any of it is in companies with a known size. */
export function companySizes(portfolio: PortfolioResponse): KindShare[] {
  const pct = (label: string) => portfolio.market_cap_allocation.find((s) => s.label === label)?.weight_pct ?? 0;
  const known = [
    { label: "Large", pct: pct("large_cap") },
    { label: "Mid", pct: pct("mid_cap") },
    { label: "Small", pct: pct("small_cap") },
  ];
  if (known.reduce((sum, size) => sum + size.pct, 0) < 5) return [];
  return [...known, { label: "Foreign or newly listed", pct: pct("other_shares") }].filter(
    (size) => size.pct >= SMALLEST_SHARE_PCT,
  );
}

/** "9%", "0%", or "0.4%" when rounding would hide it. */
export function sharePct(pct: number): string {
  return pct > 0 && pct < 1 ? `${pct.toFixed(1)}%` : `${Math.round(pct)}%`;
}
