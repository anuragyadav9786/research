import { getFundDrawdown, getFundInvestmentValue, getFundNavHistory } from "@/lib/api";

export const EXAMPLE_LUMPSUM = 10000;
export const EXAMPLE_SIP = 1000;

/** Everything the Simple views show for one fund. */
export async function loadSimpleFigures(fundId: number) {
  // Awaited on its own first: it triggers the one-time history download for
  // a fund nobody has opened before (see the note in the detailed view).
  const history = await getFundNavHistory(fundId);
  const [once, monthly, drawdown] = await Promise.all([
    getFundInvestmentValue(fundId, { lumpsum: EXAMPLE_LUMPSUM }),
    getFundInvestmentValue(fundId, { sip_amount: EXAMPLE_SIP, sip_frequency: "monthly" }),
    getFundDrawdown(fundId),
  ]);
  return { history, once, monthly, drawdown };
}

export type SimpleFigures = Awaited<ReturnType<typeof loadSimpleFigures>>;
