import { plainCategory } from "@/lib/plainCategory";
import type { FundDetail } from "@/types/fund";
import type { OverlapResponse } from "@/types/overlap";

const VERDICTS: Record<string, string> = {
  low_overlap: "They own mostly different things.",
  moderate_overlap: "They share a fair part of their investments.",
  high_overlap: "They own mostly the same things, so having both spreads your money less than it may seem.",
};

/** The share of money two funds have in the same investments and what it
 * means, or no share and the reason we cannot give one. */
export function alikeResult(
  overlap: OverlapResponse | null,
  funds: [FundDetail, FundDetail],
): { pct: number | null; text: string } {
  if (!overlap) return { pct: null, text: "We could not load what these funds own. Please try again." };
  if (!overlap.available || overlap.weighted_overlap_pct === null) {
    const missing = [
      overlap.as_of_date_a ? null : overlap.fund_a.scheme_name,
      overlap.as_of_date_b ? null : overlap.fund_b.scheme_name,
    ].filter(Boolean);
    return {
      pct: null,
      text: `We do not have the list of investments of ${missing.join(" or ") || "one of these funds"}.`,
    };
  }

  const pct = overlap.weighted_overlap_pct;
  // A fund of funds lists the funds it buys, not what those funds own.
  if (pct < 20 && funds.some((fund) => plainCategory(fund.category)?.label === "Fund of funds")) {
    return {
      pct: null,
      text: "At least one of these puts its money in other funds, and we cannot look inside those.",
    };
  }
  const text =
    overlap.common_securities_count === 0
      ? "They have no investments in common."
      : (VERDICTS[overlap.overlap_label ?? ""] ?? "");
  return { pct, text };
}
