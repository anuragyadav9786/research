import { AlikeCard } from "./AlikeCard";
import { AlikePairsCard, type FundPair } from "./AlikePairsCard";
import { MoneyCompare } from "./MoneyCompare";
import { SimpleCard } from "@/components/fund/simple/SimpleCard";
import { lastCalendarYears } from "@/lib/calendarYears";
import { formatMonthYear, formatRupees } from "@/lib/format";
import { EXAMPLE_LUMPSUM, type SimpleFigures } from "@/lib/simpleFigures";
import type { FundDetail } from "@/types/fund";

export interface CompareSide {
  fund: FundDetail;
  figures: SimpleFigures;
}

function marketLine({ figures }: CompareSide): string {
  const years = lastCalendarYears(figures.history.fund_points, figures.history.benchmark_points);
  if (years.length === 0) return "We cannot compare this one yet.";
  const wins = years.filter((y) => y.fundPct > y.marketPct).length;
  return `Ahead in ${wins} of ${years.length} full year${years.length === 1 ? "" : "s"} (${years[0].year}–${years.at(-1)!.year}).`;
}

function fallLine({ figures }: CompareSide) {
  const { drawdown, history } = figures;
  if (!drawdown.available || drawdown.max_drawdown_pct === null) {
    return <span className="text-slate-400">Not enough history to show this.</span>;
  }
  const lost = (EXAMPLE_LUMPSUM * Math.min(100, Math.abs(drawdown.max_drawdown_pct))) / 100;
  const since = history.fund_points[0]?.date;
  return (
    <>
      <span className="block text-2xl font-bold text-rose-400">▼ {formatRupees(lost)}</span>
      <span className="block text-sm text-slate-400">
        on every {formatRupees(EXAMPLE_LUMPSUM)}
        {since && <>, since {formatMonthYear(since)}</>}
      </span>
    </>
  );
}

export function SimpleCompare({
  sides,
  pairs,
}: {
  sides: CompareSide[];
  pairs: FundPair[];
}) {
  return (
    <>
      <MoneyCompare
        sides={sides.map(({ fund, figures }) => ({
          name: fund.scheme_name,
          once: figures.once,
          monthly: figures.monthly,
        }))}
      />
      <SimpleCard title="Better than the market?" subtitle="Each fund against its own market yardstick">
        <dl className="mt-4 space-y-3">
          {sides.map((side) => (
            <div key={side.fund.id}>
              <dt className="text-sm font-semibold">{side.fund.scheme_name}</dt>
              <dd>{marketLine(side)}</dd>
              {side.figures.history.benchmark_name && (
                <dd className="text-xs text-slate-500">Yardstick: {side.figures.history.benchmark_name}</dd>
              )}
            </div>
          ))}
        </dl>
      </SimpleCard>
      <SimpleCard title="In bad times?" subtitle="Each fund's biggest fall">
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          {sides.map((side) => (
            <div key={side.fund.id}>
              <dt className="text-sm font-semibold">{side.fund.scheme_name}</dt>
              <dd className="mt-1">{fallLine(side)}</dd>
            </div>
          ))}
        </dl>
      </SimpleCard>
      {pairs.length === 1 ? (
        <AlikeCard overlap={pairs[0].overlap} funds={pairs[0].funds} />
      ) : (
        <AlikePairsCard pairs={pairs} />
      )}
    </>
  );
}
