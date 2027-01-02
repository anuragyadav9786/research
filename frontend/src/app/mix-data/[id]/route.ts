import { ApiError, getFundNavHistory, getIndexMonths, getMixFund } from "@/lib/api";
import { prepareFundGraph } from "@/lib/fundGraph";
import type { MonthlyPrices } from "@/types/fundMix";

// PREVIEW ONLY: month ends from the daily prices, until the live backend sends them.
async function withMonthEnds<T extends MonthlyPrices>(data: T, fundId: number, of: "fund" | "benchmark"): Promise<T> {
  if (data.month_ends) return data;
  const months = prepareFundGraph(await getFundNavHistory(fundId)).months.filter((month) => month[of] !== null);
  if (!months.length) return data;
  const prices = [100];
  for (const month of months) prices.push(prices[prices.length - 1] * (1 + month[of]!));
  const before = months[0].key - 1;
  const first_month = `${Math.floor(before / 12)}-${String((before % 12) + 1).padStart(2, "0")}`;
  return { ...data, month_ends: { first_month, prices } };
}
const NIFTY_500_FUND = 1833;

// Prices change once a day. Vercel keeps the answer, so most visits cost the
// backend nothing.
const KEEP = {
  "Cache-Control": "public, max-age=3600",
  "Vercel-CDN-Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
};
const DO_NOT_KEEP = { "Cache-Control": "no-store" };

/** What "Build a portfolio" needs for one fund, or for the Nifty 500 when the
 * id is "index". */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const fundId = Number(id);
  if (id !== "index" && (!Number.isInteger(fundId) || fundId <= 0)) {
    return Response.json({}, { status: 404, headers: DO_NOT_KEEP });
  }
  try {
    if (id === "index") {
      const index = await withMonthEnds(await getIndexMonths(), NIFTY_500_FUND, "benchmark");
      return Response.json(index, { headers: index.prices.length ? KEEP : DO_NOT_KEEP });
    }
    const found = await getMixFund(fundId);
    const fund = found.history_pending ? found : await withMonthEnds(found, fundId, "fund");
    return Response.json(fund, { headers: fund.history_pending ? DO_NOT_KEEP : KEEP });
  } catch (error) {
    const status = error instanceof ApiError && error.status === 404 ? 404 : 502;
    return Response.json({}, { status, headers: DO_NOT_KEEP });
  }
}
