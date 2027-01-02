import { getIndexableFunds, listAmcs } from "@/lib/api";
import { FUND_KINDS } from "@/lib/fundKinds";
import { GUIDES } from "@/lib/guides";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

const PAGES = [
  "/",
  "/research",
  ...FUND_KINDS.map(({ slug }) => `/funds/${slug}`),
  "/research/amcs",
  "/research/compare",
  "/research/highest-returns",
  "/research/screener",
  "/research/securities",
  "/market",
  "/portfolio",
  "/portfolio/build",
  "/calculators",
  "/calculators/goal",
  "/calculators/monthly-saving",
  "/calculators/one-time",
  "/learn",
  "/learn/guess-the-month",
  ...GUIDES.map((guide) => `/learn/${guide.slug}`),
  "/methodology",
  "/why-thinkfin",
  "/privacy",
  "/disclaimer",
];

/** A route of our own rather than Next's sitemap.ts, so that a sleeping
 * backend gives "try later" and never a list with the funds missing. The
 * good copy is kept by Vercel and refreshed about once a day. */
export async function GET() {
  try {
    const [{ fund_ids }, { items: amcs }] = await Promise.all([getIndexableFunds(), listAmcs()]);
    const paths = [
      ...PAGES,
      ...amcs.filter((amc) => amc.scheme_count > 0).map((amc) => `/research/amcs/${amc.id}`),
      ...fund_ids.map((id) => `/research/${id}`),
    ];
    const urls = paths.map((path) => `<url><loc>${SITE_URL}${path}</loc></url>`).join("\n");
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      {
        headers: {
          "Content-Type": "application/xml",
          "Cache-Control": "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800",
        },
      },
    );
  } catch {
    return new Response("The list of pages is not available right now.", {
      status: 503,
      headers: { "Retry-After": "3600", "Cache-Control": "no-store" },
    });
  }
}
