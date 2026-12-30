import { formatDate, formatPct, signColorClass } from "@/lib/format";
import type { RegimeBehavior } from "@/types/marketRegime";

export function MarketRegimeTable({ regimes }: { regimes: RegimeBehavior[] }) {
  const covered = regimes.filter((r) => r.fund_available).reverse();
  const missed = regimes.length - covered.length;
  return (
    <div className="space-y-3">
      {covered.map((r) => (
        <div key={r.start_date} className="rounded-lg border border-slate-800 bg-[var(--surface-1)] shadow-sm p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div>
              <span className="text-sm font-medium">{r.regime_name}</span>
              <span className="text-sm text-slate-500 ml-2">
                {formatDate(r.start_date)} to {r.end_date ? formatDate(r.end_date) : "now"}
                {r.market_change_pct != null && <> · Nifty 500 {formatPct(r.market_change_pct, 1)}</>}
              </span>
            </div>
            <span className={`text-sm font-medium ${signColorClass(r.fund_return_pct)}`}>
              {formatPct(r.fund_return_pct)}
              {r.benchmark_available && (
                <span className="text-slate-500 font-normal"> vs {formatPct(r.benchmark_return_pct)}</span>
              )}
            </span>
          </div>
          <p className="text-sm text-slate-400">{r.summary}</p>
        </div>
      ))}
      {missed > 0 && (
        <p className="text-sm text-slate-500">
          {missed} other {missed === 1 ? "period is" : "periods are"} not shown because we do not have this fund&apos;s
          prices for the whole of {missed === 1 ? "it" : "them"}.
        </p>
      )}
    </div>
  );
}
