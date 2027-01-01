import type { Metadata } from "next";

import { plainCategory } from "@/lib/plainCategory";
import type { FundDetail } from "@/types/fund";

/** What a search result and a shared link show for one fund. It promises only
 * what the page can show, and a page with neither prices nor a fee asks
 * search engines to leave it out until there is something to read. */
export function fundPageMetadata(fund: FundDetail): Metadata {
  const hasFigures = !fund.history_pending;
  return {
    title: `${fund.scheme_name} Direct Growth${hasFigures ? ": monthly returns and SIP" : ""} — ThinkFin`,
    description: [
      `${fund.scheme_name} (Direct Growth) from ${fund.amc_name}.`,
      plainCategory(fund.category)?.description,
      hasFigures && "See how much it rose or fell each month and what a monthly SIP became, in plain words. Free.",
    ]
      .filter(Boolean)
      .join(" "),
    robots: hasFigures || fund.fees ? undefined : { index: false, follow: true },
  };
}
