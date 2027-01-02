import Link from "next/link";

import { SiteHeader } from "@/components/layout/SiteHeader";

export const metadata = {
  title: "Data & Methodology — ThinkFin",
  description:
    "Where ThinkFin's mutual fund figures come from and how each one is worked out.",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold text-slate-100">{title}</h2>
      <div className="mt-2 space-y-3 text-sm text-slate-300">{children}</div>
    </section>
  );
}

/** The product-upgrade brief's Section 10 — a dedicated, investor-facing
 * page for how ThinkFin's numbers are actually produced. The underlying
 * facts here already exist as developer-facing documentation
 * (docs/data-sources.md, docs/analytics-methodology.md) and as per-
 * response disclaimer/methodology_note fields scattered across the API —
 * this page doesn't compute anything new, it translates and consolidates
 * what's already true into plain English in one place. */
export default function MethodologyPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <SiteHeader />

      <main className="px-8 py-10 max-w-3xl mx-auto space-y-10">
        <div>
          <h1 className="text-2xl font-semibold">Data &amp; Methodology</h1>
          <p className="text-slate-400 text-sm mt-2">
            Every number on this platform is either real, ingested market data or explicitly labelled sample data —
            never a blend presented as if it were one thing. This page explains where the data comes from, how
            often it updates, and exactly how each metric is calculated.
          </p>
        </div>

        <Section title="Where the NAV data comes from">
          <p>
            Fund NAV (Net Asset Value) history comes from two real sources, both published by or sourced from AMFI
            (the Association of Mutual Funds in India):
          </p>
          <ul className="list-disc list-inside space-y-1.5">
            <li>
              <span className="text-slate-100 font-medium">AMFI&rsquo;s daily NAV feed</span> (NAVAll.txt) — the
              day&rsquo;s NAV for every fund in India, published once per business day directly by AMFI.
            </li>
            <li>
              <span className="text-slate-100 font-medium">api.mfapi.in</span> — a third-party service that
              republishes AMFI&rsquo;s own official historical NAV data, used to backfill a fund&rsquo;s full price
              history the first time its research page is viewed (not on a schedule).
            </li>
          </ul>
          <p>
            Some funds on this platform are currently sample data — entirely fictional funds used to demonstrate
            the platform while real data onboarding is in progress. Sample funds are always named distinctly (e.g.
            &ldquo;Northbridge&rdquo;, &ldquo;Meridian&rdquo;) and their AMC name is explicitly suffixed &ldquo;(Sample
            Data)&rdquo; wherever it appears — they are never presented as if they were real, investable funds.
          </p>
        </Section>

        <Section title="Yearly costs">
          <p>
            A fund&rsquo;s yearly cost (its total expense ratio) comes from the figures AMFI publishes for every fund
            house, checked once a day. The total is made of the fund house&rsquo;s own fee, the cost of the
            fund&rsquo;s buying and selling, and taxes. We always show the total and split it into the fund house&rsquo;s own
            fee and the rest. AMFI states every part as a yearly rate. A new fund&rsquo;s first purchases can therefore
            look very large for a while, although its own fee has not changed. A fund whose fee AMFI does not report, or reports as zero, is
            shown as having no fee information, never as free.
          </p>
        </Section>

        <Section title="How often the data updates">
          <p>
            The live AMFI feed updates once per business day, matching AMFI&rsquo;s own publishing schedule. A
            fund&rsquo;s full historical backfill happens once, on-demand, the first time its research page is
            requested — after that, its history is stored and reused rather than re-fetched. A fund&rsquo;s page shows
            whole months only: a month is added once it has ended, and &ldquo;How we work this out&rdquo; gives the first
            and last price used.
          </p>
        </Section>

        <Section title="Benchmark methodology">
          <p>
            Where a fund has a stated benchmark index (e.g. Nifty 50 TRI, Nifty Midcap 150 TRI), all benchmark
            comparisons of that fund — monthly returns, drawdown, beta, alpha, capture ratios — are computed
            from that fund&rsquo;s own actual linked benchmark series, not a generic stand-in index.
          </p>
        </Section>

        <Section title="Category averages">
          <p>
            Category averages compare every fund over the same last three years, and state how many funds are behind
            them. For biggest fall and volatility, that means funds whose prices we hold for all three years. With
            fewer than five funds, no average is shown.
          </p>
        </Section>

        <Section title="Upside and downside capture">
          <p>
            <span className="text-slate-100 font-medium">Downside capture</span> takes every calendar month in which
            the benchmark fell and compares the fund&rsquo;s average return in those months with the
            benchmark&rsquo;s. At 80%, the fund fell about 80 paise for every rupee the benchmark fell.{" "}
            <span className="text-slate-100 font-medium">Upside capture</span> does the same for the months in which
            the benchmark rose. Both use the full history the fund and its benchmark share, and are shown as
            &ldquo;N/A&rdquo; when there are fewer than 12 complete months.
          </p>
        </Section>

        <Section title="Rolling-return methodology">
          <p>
            A rolling return answers: &ldquo;if I had invested for this exact holding period starting on any
            historical date, what would my return have been?&rdquo; ThinkFin computes this for every historically
            possible starting date and reports the full spread — worst, 10th/25th/median/75th/90th percentile, and
            best outcome — rather than a single figure. This is what &ldquo;Consistency&rdquo; means throughout
            this platform: how much the outcome varied depending on when you happened to invest.
          </p>
        </Section>

        <Section title="Drawdown and recovery calculation">
          <p>
            <span className="text-slate-100 font-medium">Maximum drawdown</span> is the single worst peak-to-trough
            decline in a fund&rsquo;s NAV history — the largest fall from a previous high point before a new
            recovery. <span className="text-slate-100 font-medium">Recovery period</span> is the number of days
            from that trough until the NAV climbed back to its pre-drawdown peak. A fund that hasn&rsquo;t yet
            climbed back is shown as &ldquo;not yet recovered,&rdquo; never a fabricated recovery date.
          </p>
        </Section>

        <Section title="Treatment of missing or invalid NAVs">
          <p>
            Any incoming NAV record with a missing field, a non-numeric or non-positive value, an unparseable date,
            or a duplicate entry for a date already recorded is rejected before it ever reaches this platform&rsquo;s
            database — it is never guessed at, interpolated, or silently defaulted to zero. A metric that needs
            more history than a fund currently has (e.g. a 5-year return for a fund with 3 years of data) is shown
            as &ldquo;not enough NAV history yet,&rdquo; never as a misleading N/A treated as zero.
          </p>
        </Section>

        <Section title="Fund mergers and renaming">
          <p>
            ThinkFin does not yet have a documented, automated process for detecting and handling fund mergers or
            scheme renaming events. If a real-world fund merges into another or changes its name, its historical
            data may currently appear inconsistent or be attributed to the wrong scheme identity until this is
            explicitly built. This is a known, stated limitation rather than a silently unhandled edge case.
          </p>
        </Section>

        <Section title="Historical-data limitations">
          <ul className="list-disc list-inside space-y-1.5">
            <li>Real AMFI data ingestion for this platform is recent — many funds don&rsquo;t yet have enough history for long-horizon metrics (5Y/7Y/10Y returns, rolling windows). This is shown honestly rather than hidden.</li>
            <li>Market-cycle behaviour and Market Pulse use past rises and falls worked out from the Nifty 500 with dividends included. A fall is a drop of 15% or more from the last high; it ends at its lowest point, once the index is up 25% from there or back above the old high. The cut-offs are our choice, and different ones would give different periods. A fund is only shown for periods it had prices for from start to end.</li>
            <li>&ldquo;What if the market falls?&rdquo; on an uploaded statement takes what each fund is worth today and moves it with that fund&rsquo;s own past prices, from the day the market began to fall. Funds without prices for the whole fall are left out and listed. It shows what happened before, not what will happen.</li>
            <li>Stress-test scenarios only model shocks this platform has real exposure data for (broad market, sector, market-cap concentration). Interest-rate, recession, currency, and inflation scenarios are explicitly marked as not modeled rather than estimated with invented sensitivity figures.</li>
            <li>Sharpe and Sortino ratios currently assume a fixed 7% annual risk-free rate — a documented placeholder, not a live rate feed.</li>
          </ul>
        </Section>

        <Section title="Illustrative examples vs. real figures">
          <p>
            Wherever this platform translates a percentage into a rupee amount (for example, &ldquo;a hypothetical
            ₹10,00,000 investment&rdquo;), that rupee figure is explicitly labelled illustrative — it applies a
            fund&rsquo;s real, computed percentage to a round, easy-to-follow principal, not a projection, a real
            investor&rsquo;s actual holding, or a recommendation. The underlying percentage itself is always real,
            computed data.
          </p>
        </Section>

        <p className="text-xs text-slate-600 border-t border-slate-900 pt-4">
          ThinkFin shows information, not investment advice. Historical performance does not guarantee future
          results.{" "}
          <Link href="/why-thinkfin" className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2">
            Why ThinkFin? →
          </Link>
        </p>
      </main>
    </div>
  );
}
