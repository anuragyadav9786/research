"use client";

import { useMemo } from "react";

import { BarGraph } from "@/components/fund/graph/BarGraph";
import { changeFigure, FigureGrid } from "@/components/fund/graph/Figures";
import { Disclosure } from "@/components/fund/Disclosure";
import { changeColour, formatChange, monthlyFigures, monthName, type FundMonth } from "@/lib/fundGraph";
import { mixMonths, toSeries, type MixMonth } from "@/lib/fundMix";
import { JAN_2013 } from "./GrowthGraph";
import type { ReadyMix } from "./MixResult";

/** The picked month: the market, then each fund, the one that added most first. */
function MonthDetail({ month, names }: { month: MixMonth; names: string[] }) {
  const rows = month.funds.map((fund, i) => ({ ...fund, name: names[i] })).sort((a, b) => b.added - a.added);
  const last = rows.length - 1;
  const tag = (i: number) => {
    if (last === 0) return null;
    if (i === 0 && rows[0].added > 0) return "Helped most";
    return i === last && rows[last].added < 0 ? "Hurt most" : null;
  };
  return (
    <div className="mt-4 rounded-2xl bg-[var(--canvas)] px-4 py-2">
      <p className="py-2 text-sm text-slate-400">In {monthName(JAN_2013 + month.month)}</p>
      <ul>
        {rows.map(({ name, change }, i) => (
          <li key={name} className="flex items-baseline justify-between gap-3 border-t border-slate-800 py-2">
            <span>
              {name}
              {tag(i) && <span className="block text-sm text-slate-400">{tag(i)}</span>}
            </span>
            <b className={`flex-none tabular-nums ${changeColour(change)}`}>{formatChange(change)}</b>
          </li>
        ))}
        {month.market !== null && (
          <li className="flex items-baseline justify-between gap-3 border-t border-slate-700 py-2 text-slate-400">
            Nifty 500
            <b className={`flex-none tabular-nums ${changeColour(month.market)}`}>{formatChange(month.market)}</b>
          </li>
        )}
      </ul>
    </div>
  );
}

/** A bar for each month, as on the fund pages and from the same prices. */
export function MonthBars({ mix: { mix, indexEnds, years } }: { mix: ReadyMix }) {
  const months = useMemo(() => {
    const parts = mix.map(({ fund, share }) => ({ ends: toSeries(fund.month_ends), share }));
    if (!parts.every((part): part is { ends: NonNullable<typeof part.ends>; share: number } => part.ends !== null)) return [];
    return mixMonths(parts, indexEnds, years * 12);
  }, [mix, indexEnds, years]);
  if (months.length === 0) return <p className="mt-4 text-slate-400">We do not have the months for these funds right now.</p>;

  const bars: FundMonth[] = months.map(({ month, change }) => ({ key: JAN_2013 + month, fund: change, benchmark: null }));
  const { positive, negative, best, worst } = monthlyFigures(bars);
  const names = mix.map(({ fund }) => fund.name);
  return (
    <>
      <BarGraph
        key={years}
        months={bars}
        benchmark={null}
        what="your portfolio"
        detail={(at) => <MonthDetail month={months[at]} names={names} />}
      />
      <FigureGrid
        figures={[
          { label: "Months it went up", value: String(positive), colour: "text-emerald-400" },
          { label: "Months it went down", value: String(negative), colour: "text-rose-400" },
          changeFigure("Best month", best.fund, monthName(best.key)),
          changeFigure("Worst month", worst.fund, monthName(worst.key)),
        ]}
      />
      <div className="mt-4">
        <Disclosure label="How we work this out" expandedLabel="How we work this out">
          <p className="text-sm text-slate-400">
            Each bar adds up how much every fund rose or fell that month, counted by the share you gave it. Money you add
            does not count as a rise. A month runs from the last price of the month before to its own last price, and is
            added once it has ended.
          </p>
        </Disclosure>
      </div>
    </>
  );
}
