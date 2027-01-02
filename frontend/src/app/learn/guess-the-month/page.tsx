import Link from "next/link";

import { LiveThroughIt } from "@/components/fund/graph/LiveThroughIt";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getMarketMonths } from "@/lib/api";
import { monthsFromPrices } from "@/lib/monthStory";
import { linkPreview } from "@/lib/site";

export const metadata = {
  title: "Can you guess the next month? — ThinkFin",
  description: "Live through 12 real months of the Indian share market, one at a time, and see how hard it is to tell what comes next.",
  openGraph: linkPreview("/share-game.png"),
};

// Asks for the months on each visit, so that a backend that was asleep when
// the site was built cannot leave this page empty. The answer itself is kept.
export const dynamic = "force-dynamic";

export default async function GuessTheMonthPage() {
  const market = await getMarketMonths().catch(() => null);
  const months = market?.first_month ? monthsFromPrices(market.first_month, market.prices) : [];
  return (
    <div className="min-h-screen bg-[var(--canvas)] text-white">
      <SiteHeader />
      <main className="mx-auto max-w-2xl space-y-5 px-4 py-10">
        <h1 className="text-3xl font-bold tracking-tight">Can you guess the next month?</h1>
        <p className="text-lg text-slate-400">
          Many people wait for the “right time” to invest. Try it yourself with the Nifty 500, a list of 500 of the biggest
          companies on India&rsquo;s share market.
        </p>
        {months.length > 0 ? (
          <LiveThroughIt months={months} what="the Nifty 500" />
        ) : (
          <p className="rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-6">We could not get the months right now. Please try again in a minute.</p>
        )}
        <p>
          <Link href="/research" className="text-indigo-500 underline underline-offset-4">
            Try it with a fund you know
          </Link>
          : open its page and scroll to “Live through it”.
        </p>
      </main>
    </div>
  );
}
