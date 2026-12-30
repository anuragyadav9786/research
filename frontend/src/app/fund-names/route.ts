import { listFunds } from "@/lib/api";
import type { FundNameRow } from "@/lib/fundNames";

const PAGE_SIZE = 2000;
const HEADERS = {
  // Vercel keeps the answer close to the visitor, and hands out the kept one
  // while it fetches a new one. Names change at most once a day.
  "Cache-Control": "public, max-age=3600",
  "Vercel-CDN-Cache-Control": "public, s-maxage=21600, stale-while-revalidate=604800",
};

/** Every fund's name, for matching in the browser (see lib/fundNames.ts). */
export async function GET() {
  try {
    const rows: FundNameRow[] = [];
    for (let more = true; more; ) {
      const page = await listFunds({ limit: PAGE_SIZE, offset: rows.length });
      rows.push(...page.items.map((f): FundNameRow => [f.id, f.scheme_name, f.category, f.amc_name]));
      more = page.has_more && page.items.length > 0;
    }
    if (rows.length === 0) throw new Error("No funds");
    return Response.json(rows, { headers: HEADERS });
  } catch {
    return Response.json([], { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
