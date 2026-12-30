import Link from "next/link";

import { SimpleCard } from "@/components/fund/simple/SimpleCard";
import { PastFallCard } from "@/components/portfolio/PastFallCard";
import { formatDate, formatRupees } from "@/lib/format";
import type { CASParseResponse } from "@/types/cas";

/** Funds this alike or more are worth pointing out. */
const ALIKE_PCT = 40;

const rupees = (value: number) => formatRupees(Math.round(value));
const signed = (value: number) => `${value < 0 ? "−" : "+"}${rupees(Math.abs(value))}`;
const tone = (value: number) => (value < 0 ? "text-[var(--fall)]" : "text-[var(--gain)]");

/** A statement in everyday words: what it is worth, where it is, and how
 * it compares. Describes only; it never says what to buy or sell. */
export function SimpleStatement({ result }: { result: CASParseResponse }) {
  const overview = result.overview;
  const priced = overview?.per_scheme.filter((s) => s.current_value !== null) ?? [];
  const holdings = (
    priced.length > 0
      ? priced.map((s) => ({ id: s.fund_id, name: s.scheme_name, value: s.current_value ?? 0 }))
      : result.matched_holdings.map((h) => ({ id: h.fund_id, name: h.scheme_name, value: h.market_value }))
  ).sort((a, b) => b.value - a.value);

  const total = holdings.reduce((sum, h) => sum + h.value, 0);
  const unpriced = (overview?.per_scheme.length ?? 0) - priced.length;
  const market = overview?.benchmark_comparison;
  // A yearly rate worked out from a few months of investing overstates things.
  const since = overview?.investor_behavior.investing_since;
  const overAYear = since != null && Date.now() - new Date(since).getTime() >= 365 * 24 * 60 * 60 * 1000;
  const alike = overview?.look_through_analysis?.pairwise_overlap.filter((p) => p.weighted_overlap_pct >= ALIKE_PCT) ?? [];

  return (
    <div className="space-y-4">
      {holdings.length > 0 ? (
        <section className="rounded-3xl bg-panel-wash p-6 text-[#ffffff] sm:p-8">
          <h2 className="text-lg font-semibold">
            {priced.length > 0 ? "Your money today" : `Your money on ${formatDate(result.as_of_date)}`}
          </h2>
          <p className="mt-1 text-4xl font-bold tabular-nums">{rupees(total)}</p>
          {priced.length > 0 && overview && (
            <p className="mt-3 text-sm opacity-90">
              You paid <strong>{rupees(overview.total_current_value - overview.total_unrealized_gain)}</strong> for what
              you hold now, so it is {overview.total_unrealized_gain < 0 ? "down" : "up"}{" "}
              <strong>{rupees(Math.abs(overview.total_unrealized_gain))}</strong>.
            </p>
          )}
          {overview && Math.round(overview.total_realized_gain) !== 0 && (
            <p className="mt-1 text-sm opacity-90">
              {overview.total_realized_gain > 0 ? "Gain" : "Loss"} on money you already took out:{" "}
              <strong>{rupees(Math.abs(overview.total_realized_gain))}</strong>.
            </p>
          )}
          {overAYear && overview && overview.portfolio_xirr_pct !== null && (
            <p className="mt-1 text-sm opacity-90">
              Counting when you put money in and took it out, that is about{" "}
              <strong>{overview.portfolio_xirr_pct.toFixed(1)}% a year</strong>.
            </p>
          )}
          <p className="mt-4 text-xs opacity-75">
            {priced.length > 0 ? "At the latest prices we have." : "As stated in your statement."}
            {unpriced > 0 && ` ${unpriced} fund${unpriced === 1 ? " is" : "s are"} left out as we have no price yet.`}
          </p>
        </section>
      ) : (
        <p className="rounded-2xl bg-amber-950 p-4 text-sm">
          We could not find any of the funds in this statement in our list yet.
        </p>
      )}

      {market?.available && market.portfolio_return_pct !== null && market.benchmark_blended_return_pct !== null && (
        <SimpleCard title="Compared with the market" subtitle={`${formatDate(market.start_date)} to ${formatDate(market.end_date)}`}>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            {[
              ["Your funds", market.portfolio_return_pct],
              ["Market yardstick", market.benchmark_blended_return_pct],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-slate-400">{label}</dt>
                <dd className={`text-2xl font-bold tabular-nums ${tone(Number(value))}`}>
                  {Number(value) > 0 ? "+" : ""}
                  {Number(value).toFixed(1)}%
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-slate-500">
            Total change over this period, not per year.
            {market.benchmark_coverage_pct !== null &&
              market.benchmark_coverage_pct < 99.5 &&
              ` The yardstick covers only ${market.benchmark_coverage_pct.toFixed(0)}% of your money, so treat this as a rough guide.`}
          </p>
        </SimpleCard>
      )}

      {overview?.past_falls && overview.past_falls.length > 0 && <PastFallCard falls={overview.past_falls} />}

      {holdings.length > 0 && (
        <SimpleCard title="Where your money is" subtitle={`${holdings.length} fund${holdings.length === 1 ? "" : "s"}`}>
          <ul className="mt-4 space-y-3">
            {holdings.map((h) => {
              const share = total > 0 ? (h.value / total) * 100 : 0;
              const scheme = priced.find((s) => s.fund_id === h.id && s.current_value === h.value);
              return (
                <li key={`${h.id}-${h.value}`}>
                  <div className="flex items-start justify-between gap-3 text-sm">
                    <Link href={`/research/${h.id}`} className="font-semibold hover:underline">
                      {h.name}
                    </Link>
                    <span className="shrink-0 text-right tabular-nums">
                      <span className="block font-semibold">{rupees(h.value)}</span>
                      {scheme?.unrealized_gain != null && (
                        <span className={`block text-xs ${tone(scheme.unrealized_gain)}`}>{signed(scheme.unrealized_gain)}</span>
                      )}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="h-2 flex-1 rounded-full bg-slate-800">
                      <span className="block h-2 rounded-full bg-indigo-500" style={{ width: `${share}%` }} />
                    </span>
                    <span className="w-10 text-right text-xs text-slate-500">{share.toFixed(0)}%</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </SimpleCard>
      )}

      {alike.length > 0 && (
        <SimpleCard title="Funds that are much alike" subtitle="They put money into many of the same things">
          <ul className="mt-3 space-y-2 text-sm">
            {alike.map((p) => (
              <li key={`${p.fund_a_id}-${p.fund_b_id}`}>
                <strong>{p.fund_a_name}</strong> and <strong>{p.fund_b_name}</strong>: {p.weighted_overlap_pct.toFixed(0)}%
                the same.
              </li>
            ))}
          </ul>
        </SimpleCard>
      )}

      {result.unmatched_holdings.length > 0 && (
        <SimpleCard title="Not counted" subtitle="These are not in our list yet">
          <ul className="mt-3 space-y-1 text-sm">
            {result.unmatched_holdings.map((h) => (
              <li key={h.isin} className="flex justify-between gap-3">
                <span>{h.scheme_name}</span>
                <span className="shrink-0 tabular-nums">{rupees(h.market_value)}</span>
              </li>
            ))}
          </ul>
        </SimpleCard>
      )}

      <p className="text-center text-xs text-slate-500">
        Switch to Detailed for tax, holding period, SIP history and more.
      </p>
    </div>
  );
}
