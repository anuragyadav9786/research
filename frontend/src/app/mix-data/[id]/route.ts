import { ApiError, getIndexMonths, getMixFund } from "@/lib/api";

// Prices change once a day. Vercel keeps the answer, so most visits cost the
// backend nothing.
const KEEP = {
  "Cache-Control": "public, max-age=3600",
  "Vercel-CDN-Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
};
const DO_NOT_KEEP = { "Cache-Control": "no-store" };

/** What "Test a mix of funds" needs for one fund, or for the Nifty 500 when the
 * id is "index". */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const fundId = Number(id);
  if (id !== "index" && (!Number.isInteger(fundId) || fundId <= 0)) {
    return Response.json({}, { status: 404, headers: DO_NOT_KEEP });
  }
  try {
    if (id === "index") {
      const index = await getIndexMonths();
      return Response.json(index, { headers: index.prices.length ? KEEP : DO_NOT_KEEP });
    }
    const fund = await getMixFund(fundId);
    return Response.json(fund, { headers: fund.history_pending ? DO_NOT_KEEP : KEEP });
  } catch (error) {
    const status = error instanceof ApiError && error.status === 404 ? 404 : 502;
    return Response.json({}, { status, headers: DO_NOT_KEEP });
  }
}
