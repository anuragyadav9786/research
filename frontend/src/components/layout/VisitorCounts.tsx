"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

/** Only the page's own address is counted. The "?" part can hold what someone
 * typed in search, so it is never sent. Our own /admin pages are left out. */
function pageOnly(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = new URL(event.url);
  if (/^\/admin(\/|$)/.test(url.pathname)) return null;
  return { ...event, url: url.origin + url.pathname };
}

/** Counts visits and page views with Vercel Web Analytics (no cookies).
 * The figures are in the Vercel project's Analytics tab. */
export function VisitorCounts() {
  return <Analytics beforeSend={pageOnly} />;
}
