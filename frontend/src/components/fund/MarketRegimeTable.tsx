import { formatDate, formatPct, signColorClass } from "@/lib/format";
import type { RegimeBehavior } from "@/types/marketRegime";

export function MarketRegimeTable({ regimes }: { regimes: RegimeBehavior[] }) {
  return (
    <div className="space-y-3">
      {[...regimes].reverse().map((r) => (
        <div key={r.start_date} className="rounded-lg border border-slate-800 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div>
              <span className="text-sm font-medium">{r.regime_name}</span>
              <span className="text-xs text-slate-500 ml-2">
                {formatDate(r.start_date)} to {r.end_date ? formatDate(r.end_date) : "now"}
                {r.market_change_pct != null && <> · Nifty 500 {formatPct(r.market_change_pct, 1)}</>}
              </span>
            </div>
            {r.fund_available && (
              <span className={`text-sm font-medium ${signColorClass(r.fund_return_pct)}`}>
                {formatPct(r.fund_return_pct)}
                {r.benchmark_available && (
                  <span className="text-slate-500 font-normal"> vs {formatPct(r.benchmark_return_pct)}</span>
                )}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-400">{r.summary}</p>
        </div>
      ))}
    </div>
  );
}
