import { getFundFresh, loadFundHistory } from "@/lib/api";

/** Loads a fund's past prices into the database the first time a person opens
 * it. Kept apart from the fund page, and closed to crawlers in robots.ts, so
 * that search engines reading every fund cannot fill the database. */
export async function POST(_request: Request, { params }: { params: Promise<{ fundId: string }> }) {
  const fundId = Number((await params).fundId);
  if (!Number.isInteger(fundId) || fundId <= 0) return Response.json({ ready: false }, { status: 404 });
  try {
    await loadFundHistory(fundId);
    const fund = await getFundFresh(fundId);
    return Response.json({ ready: !fund.history_pending });
  } catch {
    return Response.json({ ready: false }, { status: 502 });
  }
}
