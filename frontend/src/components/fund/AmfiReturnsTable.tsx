import { formatDate, formatPct, signColorClass } from "@/lib/format";
import type { AmfiBenchmarkReturns } from "@/types/fund";

export function AmfiReturnsTable({ returns }: { returns: AmfiBenchmarkReturns }) {
  return (
    <section>
      <h2 className="text-sm uppercase tracking-wide text-slate-500 mb-1">Against Its Benchmark (AMFI)</h2>
      <p className="text-xs text-slate-500 mb-3">
        {returns.benchmark_name} · annualised, Direct plan, up to {formatDate(returns.as_of_date)}
      </p>
      <div className="rounded-lg border border-slate-800 p-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="py-1 font-normal">Period</th>
              <th className="py-1 font-normal text-right">Fund</th>
              <th className="py-1 font-normal text-right">Benchmark</th>
              <th className="py-1 font-normal text-right">Difference</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {returns.periods.map((p) => (
              <tr key={p.years} className="border-t border-slate-900">
                <td className="py-1.5">{p.years}Y</td>
                <td className="py-1.5 text-right">{formatPct(p.fund_pct)}</td>
                <td className="py-1.5 text-right">{formatPct(p.benchmark_pct)}</td>
                <td className={`py-1.5 text-right ${signColorClass(p.fund_pct - p.benchmark_pct)}`}>
                  {formatPct(p.fund_pct - p.benchmark_pct)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
