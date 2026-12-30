import { ArrowDown, ArrowUp, Check, Equal, type LucideIcon, Scale, TriangleAlert } from "lucide-react";

import type { YearComparison } from "@/lib/calendarYears";
import { formatMonthYear, formatRupees } from "@/lib/format";
import type { AmfiBenchmarkReturns, DrawdownResponse, InvestmentValueResponse } from "@/types/fund";

const EXAMPLE_AMOUNT = 10000;
const PERIODS = [
  ["5y", "5 years"],
  ["3y", "3 years"],
  ["1y", "1 year"],
] as const;

type Tone = "good" | "mixed" | "bad" | "plain";

interface Line {
  tone: Tone;
  icon: LucideIcon;
  title: string;
  detail: string;
}

const TONE_CLASS: Record<Tone, string> = {
  good: "bg-emerald-600 text-[#ffffff]",
  mixed: "bg-amber-500 text-white",
  bad: "bg-rose-600 text-[#ffffff]",
  plain: "bg-indigo-500 text-[#ffffff]",
};

function moneyLine(once: InvestmentValueResponse): Line | null {
  const period = PERIODS.find(([key]) => once.windows[key].available);
  if (!period) return null;
  const { total_value: value, lumpsum_invested: putIn } = once.windows[period[0]];
  if (value === null || putIn === null) return null;
  // Compared as shown, so the words never disagree with the two amounts.
  const change = Math.round(value) - Math.round(putIn);
  const detail = `${formatRupees(putIn)} became ${formatRupees(value)} in ${period[1]}`;
  if (change === 0) return { tone: "mixed", icon: Equal, title: "Your money stayed the same", detail };
  return change > 0
    ? { tone: "good", icon: ArrowUp, title: "Your money grew", detail }
    : { tone: "bad", icon: ArrowDown, title: "Your money shrank", detail };
}

function joinWords(words: string[]): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

function marketLine(years: YearComparison[], amfi: AmfiBenchmarkReturns | null | undefined): Line | null {
  let wins: number;
  let total: number;
  let detail: string;
  if (years.length > 0) {
    total = years.length;
    wins = years.filter((y) => y.fundPct > y.marketPct).length;
    if (total === 1) detail = `In ${years[0].year}`;
    else if (wins === total) detail = `In each of the last ${total} years`;
    else detail = wins === 0 ? `In any of the last ${total} years` : `In ${wins} of the last ${total} years`;
  } else {
    // The same periods the market card falls back to.
    const periods = amfi?.periods.filter((p) => p.years <= 5) ?? [];
    if (periods.length === 0) return null;
    const ahead = periods.filter((p) => p.fund_pct > p.benchmark_pct);
    total = periods.length;
    wins = ahead.length;
    const shown = wins === 0 ? periods : ahead;
    detail = `Over the last ${joinWords(shown.map((p) => (p.years === 1 ? "1 year" : `${p.years} years`)))}`;
  }
  // The same look whatever the result: a comparison, not a grade.
  const line = { tone: "plain", icon: Scale, detail } as const;
  if (wins === total) return { ...line, title: "Ahead of its market index" };
  if (wins === 0) return { ...line, title: "Not ahead of its market index" };
  return { ...line, title: "Sometimes ahead of its market index" };
}

function fallLine(drawdown: DrawdownResponse, since: string | null): Line | null {
  if (!drawdown.available || drawdown.max_drawdown_pct === null) return null;
  const fallPct = Math.min(100, Math.abs(drawdown.max_drawdown_pct));
  const lowest = EXAMPLE_AMOUNT * (1 - fallPct / 100);
  const from = since ? ` since ${formatMonthYear(since)}` : "";
  const detail = `At worst${from}, ${formatRupees(EXAMPLE_AMOUNT)} dropped to ${formatRupees(lowest)}`;
  if (fallPct >= 20) return { tone: "bad", icon: TriangleAlert, title: "Big falls along the way", detail };
  if (fallPct >= 5) return { tone: "mixed", icon: TriangleAlert, title: "Some falls along the way", detail };
  return { tone: "good", icon: Check, title: "Only small falls so far", detail };
}

/** Answers the home page's question ("is your fund really doing well?") before
 * the cards below explain it. */
export function ShortAnswer({
  once,
  years,
  amfiReturns,
  drawdown,
  since,
}: {
  once: InvestmentValueResponse;
  years: YearComparison[];
  amfiReturns?: AmfiBenchmarkReturns | null;
  drawdown: DrawdownResponse;
  since: string | null;
}) {
  const lines = [moneyLine(once), marketLine(years, amfiReturns), fallLine(drawdown, since)].filter(
    (line): line is Line => line !== null,
  );
  if (lines.length === 0) return null;

  return (
    <section className="rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-6 shadow-sm">
      <h2 className="text-lg font-semibold">The short answer</h2>
      <ul className="mt-4 grid gap-4 md:grid-cols-3">
        {lines.map((line) => (
          <li key={line.title} className="flex items-start gap-3">
            <span className={`flex h-8 w-8 flex-none items-center justify-center rounded-full ${TONE_CLASS[line.tone]}`}>
              <line.icon aria-hidden="true" className="h-4 w-4" strokeWidth={2.5} />
            </span>
            <span>
              <b className="block leading-snug">{line.title}</b>
              <span className="block text-sm text-slate-400">{line.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
