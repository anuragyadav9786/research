import Link from "next/link";

import { SiteHeader } from "@/components/layout/SiteHeader";
import { getMarketPulse } from "@/lib/api";
import { formatDate, formatPct, signColorClass } from "@/lib/format";
import { isRise } from "@/lib/marketPeriods";

export const metadata = {
  title: "Market Pulse — ThinkFin",
  description:
    "How India's main share market indices have done over 1 month, 1 year and 5 years, and every big rise and fall since 2006.",
};

export const dynamic = "force-dynamic";

export default async function MarketPulsePage() {
  const pulse = await getMarketPulse().catch(() => null);
  const newestFirst = pulse ? [...pulse.periods].reverse() : [];
  const falls = newestFirst.filter((p) => !isRise(p.regime_type));
  const deepest = falls.length > 0 ? falls.reduce((a, b) => (b.change_pct < a.change_pct ? b : a)) : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <SiteHeader active="market" />

      <main className="px-4 sm:px-8 py-10 max-w-4xl mx-auto space-y-10">
        <div>
          <h1 className="text-2xl font-semibold">Market Pulse</h1>
          <p className="text-slate-400 text-sm mt-1">
            How the share market has done lately, and how it has risen and fallen before.
          </p>
        </div>

        {!pulse && <p className="text-sm text-slate-400">We could not load market data just now. Please try again shortly.</p>}
        {pulse && pulse.indices.length === 0 && (
          <p className="text-sm text-slate-400">Market data is not available yet.</p>
        )}

        {pulse && pulse.indices.length > 0 && (
          <section>
            <h2 className="text-lg font-semibold">How the main indices have done</h2>
            <p className="text-sm text-slate-400 mt-1 mb-4">
              An index tracks a group of companies. These returns include dividends.
            </p>
            <div className="rounded-lg border border-slate-800 bg-[var(--surface-1)] overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-500">
                    <th scope="col" className="px-3 sm:px-5 py-3 text-left font-medium">Index</th>
                    <th scope="col" className="px-2 sm:px-4 py-3 text-right font-medium">1 month</th>
                    <th scope="col" className="px-2 sm:px-4 py-3 text-right font-medium">1 year</th>
                    <th scope="col" className="px-3 sm:px-5 py-3 text-right font-medium">5 years, per year</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {pulse.indices.map((index) => (
                    <tr key={index.name}>
                      <th scope="row" className="px-3 sm:px-5 py-3 text-left font-medium">
                        {index.name}
                        <span className="block text-xs font-normal text-slate-500 mt-0.5">{index.description}</span>
                        <span className="block text-xs font-normal text-slate-500">Up to {formatDate(index.as_of_date)}</span>
                      </th>
                      {[index.return_1m_pct, index.return_1y_pct, index.return_5y_pct].map((value, i) => (
                        <td key={i} className={`px-2 sm:px-4 last:pr-3 sm:last:pr-5 py-3 text-right tabular-nums ${signColorClass(value)}`}>
                          {formatPct(value, 1)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {pulse && newestFirst.length > 0 && (
          <section>
            <h2 className="text-lg font-semibold">Past rises and falls</h2>
            {deepest && (
              <p className="text-sm text-slate-400 mt-1">
                Since {formatDate(pulse.periods[0].start_date)}, the {pulse.market_index} has fallen 15% or more{" "}
                {falls.length} {falls.length === 1 ? "time" : "times"}. The deepest fall was{" "}
                {formatPct(deepest.change_pct, 1)}, {formatDate(deepest.start_date)} to{" "}
                {deepest.end_date ? formatDate(deepest.end_date) : "now"}.
              </p>
            )}
            <ol className="mt-4 rounded-lg border border-slate-800 bg-[var(--surface-1)] divide-y divide-slate-800">
              {newestFirst.map((period) => (
                <li key={period.start_date} className="px-3 sm:px-5 py-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <div>
                      <span className="font-medium">{isRise(period.regime_type) ? "Rise" : "Fall"}</span>
                      <span className="text-sm text-slate-500 ml-2">
                        {formatDate(period.start_date)} to {period.end_date ? formatDate(period.end_date) : "now"}
                      </span>
                    </div>
                    <span className={`font-semibold tabular-nums ${signColorClass(period.change_pct)}`}>
                      {formatPct(period.change_pct, 1)}
                    </span>
                  </div>
                  {period.other_indices.length > 0 && (
                    <p className="text-xs text-slate-500 mt-1">
                      {period.other_indices.map((o) => `${o.name} ${formatPct(o.change_pct, 1)}`).join(" · ")}
                    </p>
                  )}
                </li>
              ))}
            </ol>
            <p className="text-xs text-slate-500 mt-3">{pulse.methodology_note}</p>
            <p className="text-sm text-slate-400 mt-4">
              To see how a fund did in each of these periods,{" "}
              <Link href="/research" className="text-indigo-500 hover:text-indigo-600 underline">
                find the fund
              </Link>
              , choose Detailed, then open the Risk tab.
            </p>
          </section>
        )}

        {pulse && (
          <p className="text-xs text-slate-500">
            Index data: NSE Indices Limited. Past returns do not tell you what will happen next.
          </p>
        )}
      </main>
    </div>
  );
}
