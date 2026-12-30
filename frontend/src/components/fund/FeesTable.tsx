import { formatDate } from "@/lib/format";
import type { FundFees, PlanFees } from "@/types/fund";

const PARTS: [keyof PlanFees, string][] = [
  ["base", "Base expense ratio"],
  ["brokerage", "Brokerage"],
  ["transaction", "Transaction costs"],
  ["levies", "Statutory levies, including GST"],
  ["total", "Total expense ratio"],
];

export function FeesTable({ fees }: { fees: FundFees | null }) {
  return (
    <section id="fees" className="scroll-mt-28">
      <h2 className="text-xl font-semibold mb-1">Yearly fees</h2>
      {!fees ? (
        <p className="text-sm text-slate-500">AMFI does not report a fee for this fund.</p>
      ) : (
        <>
          <p className="text-sm text-slate-500 mb-3">
            Per cent of your investment a year, on {formatDate(fees.as_of_date)} · Source: AMFI
          </p>
          <div className="rounded-lg border border-slate-800 bg-[var(--surface-1)] shadow-sm p-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-sm text-slate-400">
                  <th className="py-1 font-normal">Part</th>
                  <th className="py-1 pl-4 font-normal text-right">Direct</th>
                  {fees.regular && <th className="py-1 pl-4 font-normal text-right">Regular</th>}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {PARTS.map(([part, label]) => (
                  <tr key={part} className={`border-t border-slate-900 ${part === "total" ? "font-semibold" : ""}`}>
                    <td className="py-1.5">{label}</td>
                    <td className="py-1.5 pl-4 text-right">{fees.direct[part].toFixed(2)}%</td>
                    {fees.regular && <td className="py-1.5 pl-4 text-right">{fees.regular[part].toFixed(2)}%</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-slate-500 mt-2">
            Brokerage and transaction costs are what the fund spends on trading, so they rise when it trades a lot.
            Returns on this page already have fees taken off.
          </p>
        </>
      )}
    </section>
  );
}
