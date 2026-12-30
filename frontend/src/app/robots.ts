import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

/** Keeps crawlers to one plain address per page. Addresses with a "?" are
 * searches, filters, comparisons and the detailed view: near-copies that each
 * cost the free backend real work. /load-history/ stores a fund's past prices
 * in the 500 MB database, which only a person's visit should do. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/_next/", "/icon"],
      disallow: ["/*?", "/admin/", "/load-history/", "/search-suggestions", "/fund-names", "/mix-data/"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
