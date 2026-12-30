import type { MonthsAhead } from "@/lib/monthsAhead";

const LABELS = { up: "When the market rose", down: "When the market fell" };

/** One bar for rising months and one for falling months. */
export function MonthsAheadBars({ rows }: { rows: MonthsAhead[] }) {
  return (
    <dl className="space-y-3">
      {rows.map(({ key, months, ahead }) => (
        <div key={key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <dt>{LABELS[key]}</dt>
            <dd className="flex-none tabular-nums">
              ahead in <b>{ahead}</b> of {months} months
            </dd>
          </div>
          <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-slate-800" aria-hidden="true">
            <div className="h-full bg-[var(--chart-fund)]" style={{ width: `${(ahead / months) * 100}%` }} />
          </div>
        </div>
      ))}
    </dl>
  );
}
