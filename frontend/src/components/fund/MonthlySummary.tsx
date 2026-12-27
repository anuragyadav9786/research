import { StatCard } from "@/components/fund/StatCard";
import { formatPct, signColorClass } from "@/lib/format";
import { monthLabel, summarise, type MonthlyRow } from "@/lib/monthlyReturns";

const MONTHS = 36;

/** Headline figures from the last three years of monthly returns. */
export function MonthlySummary({ rows }: { rows: MonthlyRow[] }) {
  const stats = summarise(rows.slice(-MONTHS));
  if (!stats.best || !stats.worst) return null;
  const compared = stats.compared > 0 && stats.averageGap !== null;
  return (
    <div>
      <h2 className="mb-3 text-sm uppercase tracking-wide text-slate-500">Last {stats.months} months</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Beat benchmark" value={compared ? `${stats.beat} of ${stats.compared}` : "—"} />
        <StatCard
          label="Average monthly gap"
          value={compared ? formatPct(stats.averageGap) : "—"}
          valueClassName={compared ? signColorClass(stats.averageGap) : undefined}
        />
        <StatCard
          label="Best month"
          value={formatPct(stats.best.fund, 1)}
          hint={monthLabel(stats.best.month)}
          valueClassName={signColorClass(stats.best.fund)}
        />
        <StatCard
          label="Worst month"
          value={formatPct(stats.worst.fund, 1)}
          hint={monthLabel(stats.worst.month)}
          valueClassName={signColorClass(stats.worst.fund)}
        />
      </div>
    </div>
  );
}
