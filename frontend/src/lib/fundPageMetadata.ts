import type { Metadata } from "next";

import { plainCategory } from "@/lib/plainCategory";
import type { FundDetail } from "@/types/fund";

/** What a search result and a shared link show for one fund. It promises only
 * what the page can show, and a page with neither figures nor holdings asks
 * search engines to leave it out until there is something to read. */
export function fundPageMetadata(fund: FundDetail, hasHoldings: boolean | null): Metadata {
  const hasFigures = !fund.history_pending;
  const topics = [hasFigures && "returns", hasHoldings && "holdings"].filter(Boolean).join(" and ");
  const shows = [
    hasFigures && "how it has done, how far it has fallen",
    hasHoldings && "what it owns",
  ].filter(Boolean);
  const category = plainCategory(fund.category);
  return {
    title: `${fund.scheme_name} Direct Growth${topics && `: ${topics}`} — ThinkFin`,
    description: [
      `${fund.scheme_name} (Direct Growth) from ${fund.amc_name}.`,
      category?.description,
      shows.length > 0 && `See ${shows.join(" and ")}, in plain words. Free.`,
    ]
      .filter(Boolean)
      .join(" "),
    robots: hasFigures || hasHoldings !== false ? undefined : { index: false, follow: true },
  };
}
