import type { ReactNode } from "react";

import { formatRupees, formatSpokenRupees } from "@/lib/format";
import type { YearRow } from "@/lib/savings";

/** From ₹100 crore a full figure no longer fits a phone. */
export function resultRupees(value: number): string {
  return value >= 1e9 ? formatSpokenRupees(value) : formatRupees(value);
}

export function yearsText(years: number): string {
  return years === 1 ? "1 year" : `${years} years`;
}

/** The bright blue answer card, matching the money card on fund pages, whose
 * colours are written out for the same reason. */
export function ResultCard({
  question,
  answer,
  putIn,
  growth,
  children,
}: {
  question: string;
  answer: string;
  putIn: number;
  growth: number;
  children?: ReactNode;
}) {
  return (
    <section aria-label="Answer" className="space-y-4 rounded-[28px] bg-panel-wash p-6 text-[#ffffff] sm:p-8">
      <div aria-live="polite">
        <h2 className="text-lg font-semibold">{question}</h2>
        <p className="mt-2 text-4xl font-bold tracking-tight sm:text-5xl">{answer}</p>
      </div>
      <div className="flex h-4 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        <div className="bg-panel-soft" style={{ width: `${(putIn / (putIn + growth)) * 100}%` }} />
        <div className="flex-1 bg-panel-gain" />
      </div>
      <dl className="space-y-1.5 text-sm">
        <Line swatch="bg-panel-soft" label="You put in" value={resultRupees(putIn)} />
        <Line swatch="bg-panel-gain" label="Growth, if it happens" value={resultRupees(growth)} />
      </dl>
      {children && <div className="space-y-2 border-t border-[#ffffff]/20 pt-4 text-sm">{children}</div>}
    </section>
  );
}

function Line({ swatch, label, value }: { swatch: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${swatch}`} />
      <dt>{label}</dt>
      <dd className="ml-auto font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

export function EmptyResult({ children }: { children: ReactNode }) {
  return (
    <section aria-label="Answer" aria-live="polite" className="rounded-[28px] bg-panel-wash p-6 text-[#ffffff] sm:p-8">
      <p className="text-lg font-semibold">{children}</p>
    </section>
  );
}

export function YearTable({ rows }: { rows: YearRow[] }) {
  return (
    <details className="rounded-2xl border border-slate-800 bg-[var(--surface-1)]">
      <summary className="cursor-pointer rounded-2xl px-5 py-4 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
        See it year by year
      </summary>
      <table className="w-full border-t border-slate-800 text-sm">
        <thead>
          <tr className="text-xs text-slate-500">
            <th scope="col" className="px-3 py-3 text-left font-medium sm:px-5">After</th>
            <th scope="col" className="px-2 py-3 text-right font-medium">You put in</th>
            <th scope="col" className="px-3 py-3 text-right font-medium sm:px-5">It could be</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800 border-t border-slate-800 tabular-nums">
          {rows.map((row) => (
            <tr key={row.year}>
              <th scope="row" className="whitespace-nowrap px-3 py-2.5 text-left font-normal sm:px-5">{yearsText(row.year)}</th>
              <td className="px-2 py-2.5 text-right">{resultRupees(row.putIn)}</td>
              <td className="px-3 py-2.5 text-right font-semibold sm:px-5">{resultRupees(row.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
