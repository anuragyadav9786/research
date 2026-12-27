import { SimpleCard } from "./SimpleCard";
import { formatMonthYear, formatRupees } from "@/lib/format";
import type { DrawdownResponse } from "@/types/fund";

const EXAMPLE_AMOUNT = 10000;

function recoveryLine(drawdown: DrawdownResponse): string {
  if (!drawdown.recovered) return "It has not climbed back to its earlier high yet.";
  const days = drawdown.recovery_duration_days ?? 0;
  if (days < 45) return `It climbed back in ${days} days.`;
  return `It took ${Math.round(days / 30.44)} months to climb back.`;
}

export function FallCard({ drawdown, since }: { drawdown: DrawdownResponse; since: string | null }) {
  if (!drawdown.available || drawdown.max_drawdown_pct === null) {
    return (
      <SimpleCard title="In bad times?" subtitle="We cannot show this yet">
        <p className="mt-4 text-sm text-slate-400">This fund does not have enough history.</p>
      </SimpleCard>
    );
  }
  const fallPct = Math.min(100, Math.abs(drawdown.max_drawdown_pct));
  const lost = (EXAMPLE_AMOUNT * fallPct) / 100;
  return (
    <SimpleCard title="In bad times?" subtitle={since ? `Its biggest fall since ${formatMonthYear(since)}` : "Its biggest fall"}>
      <div className="mt-4 space-y-3">
        <div className="text-4xl font-bold text-rose-400">▼ {formatRupees(lost)}</div>
        <p>
          Every {formatRupees(EXAMPLE_AMOUNT)} dropped to <b>{formatRupees(EXAMPLE_AMOUNT - lost)}</b> at the worst point.
        </p>
        <div className="flex h-4 overflow-hidden rounded-full" aria-hidden>
          <div className="bg-[var(--foreground)]" style={{ width: `${100 - fallPct}%` }} />
          <div className="flex-1 bg-[var(--fall)]" />
        </div>
        <p className="text-sm text-slate-400">{recoveryLine(drawdown)}</p>
      </div>
    </SimpleCard>
  );
}
