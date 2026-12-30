import { SimpleCard } from "./SimpleCard";
import { MonthsAheadBars } from "@/components/fund/MonthsAheadBars";
import type { YearComparison } from "@/lib/calendarYears";
import { formatDate } from "@/lib/format";
import type { MonthsAhead } from "@/lib/monthsAhead";
import type { AmfiBenchmarkReturns } from "@/types/fund";

const BAR_AREA_PX = 120;
const LABEL_PX = 20;

function summary(years: YearComparison[]): string {
  const wins = years.filter((y) => y.fundPct > y.marketPct).length;
  const total = years.length;
  if (total === 1) return wins ? `Ahead in ${years[0].year}` : `Not ahead in ${years[0].year}`;
  if (wins === total) return `Ahead in each of the last ${total} years`;
  if (wins === 0) return `Not ahead in any of the last ${total} years`;
  return `Ahead in ${wins} of the last ${total} years`;
}

const FUND_COLOUR = "var(--chart-fund)";
const MARKET_COLOUR = "var(--border-hover)";

/** Gains rise above the shared zero line and losses hang below it, so a
 * bar's colour can always say which of the two it is. */
function Bar({
  pct,
  gainRoom,
  lossRoom,
  pxPerPct,
  colour,
  label,
}: {
  pct: number;
  gainRoom: number;
  lossRoom: number;
  pxPerPct: number;
  colour: string;
  label: string;
}) {
  const height = Math.max(3, Math.abs(pct) * pxPerPct);
  const value = <b className={`text-xs leading-5 ${pct < 0 ? "text-rose-400" : ""}`}>{Math.round(pct)}%</b>;
  return (
    <div className="flex w-10 flex-col items-center" role="img" aria-label={`${label}: ${pct.toFixed(1)}%`}>
      <div className="flex flex-col items-center justify-end" style={{ height: gainRoom + LABEL_PX }}>
        {pct >= 0 && (
          <>
            {value}
            <div className="w-8 rounded-t-lg" style={{ height, background: colour }} />
          </>
        )}
      </div>
      <div className="h-px w-full bg-slate-700" />
      <div className="flex flex-col items-center" style={{ height: lossRoom }}>
        {pct < 0 && (
          <>
            <div className="w-8 rounded-b-lg" style={{ height, background: colour }} />
            {value}
          </>
        )}
      </div>
    </div>
  );
}

interface Pair {
  name: string;
  fundPct: number;
  marketPct: number;
}

function Pairs({ pairs }: { pairs: Pair[] }) {
  const all = pairs.flatMap((p) => [p.fundPct, p.marketPct]);
  const best = Math.max(0, ...all);
  const worst = Math.max(0, ...all.map((pct) => -pct));
  const pxPerPct = BAR_AREA_PX / Math.max(1, best + worst);
  const shared = {
    pxPerPct,
    gainRoom: Math.max(3, best * pxPerPct),
    lossRoom: worst > 0 ? worst * pxPerPct + LABEL_PX : 0,
  };
  return (
    <div className="mt-4 flex justify-around">
      {pairs.map((p) => (
        <div key={p.name} className="flex flex-col items-center gap-2">
          <div className="flex gap-1">
            <Bar pct={p.fundPct} {...shared} colour={FUND_COLOUR} label={`This fund, ${p.name}`} />
            <Bar pct={p.marketPct} {...shared} colour={MARKET_COLOUR} label={`Market, ${p.name}`} />
          </div>
          <div className="text-sm text-slate-400">{p.name}</div>
        </div>
      ))}
    </div>
  );
}

function Legend({ benchmarkName }: { benchmarkName: string | null }) {
  return (
    <p className="mt-3 text-sm text-slate-400">
      <span style={{ color: FUND_COLOUR }}>■</span> This fund &nbsp; <span style={{ color: MARKET_COLOUR }}>■</span> Market
      {benchmarkName && <> ({benchmarkName})</>}
    </p>
  );
}

function periodSummary(periods: AmfiBenchmarkReturns["periods"]): string {
  const wins = periods.filter((p) => p.fund_pct > p.benchmark_pct);
  if (wins.length === 0) return "Not ahead over these periods";
  if (wins.length === periods.length) return "Ahead over these periods";
  return `Ahead over ${wins.map((p) => periodName(p.years)).join(" and ")} only`;
}

function periodName(years: number): string {
  return years === 1 ? "1 year" : `${years} years`;
}

export function MarketCard({
  years,
  benchmarkName,
  amfiReturns,
  months,
}: {
  years: YearComparison[];
  benchmarkName: string | null;
  /** Used only when there are no index figures to compare year by year. */
  amfiReturns?: AmfiBenchmarkReturns | null;
  months: MonthsAhead[];
}) {
  if (years.length === 0 && amfiReturns) {
    // Three pairs fit the card; the 10-year figure stays in the detailed view.
    const periods = amfiReturns.periods.filter((p) => p.years <= 5);
    return (
      <SimpleCard title="Compared with its market index" subtitle={periodSummary(periods)}>
        <Pairs pairs={periods.map((p) => ({ name: periodName(p.years), fundPct: p.fund_pct, marketPct: p.benchmark_pct }))} />
        <Legend benchmarkName={amfiReturns.benchmark_name} />
        <p className="mt-1 text-xs text-slate-500">
          Average growth a year, up to {formatDate(amfiReturns.as_of_date)}. Source: AMFI.
        </p>
      </SimpleCard>
    );
  }
  if (years.length === 0) {
    return (
      <SimpleCard title="Compared with its market index" subtitle="We cannot compare this yet">
        <p className="mt-4 text-sm text-slate-400">
          We do not have enough market figures for this fund to compare full years.
        </p>
      </SimpleCard>
    );
  }
  return (
    <SimpleCard title="Compared with its market index" subtitle={summary(years)}>
      <Pairs pairs={years.map((y) => ({ name: String(y.year), fundPct: y.fundPct, marketPct: y.marketPct }))} />
      <Legend benchmarkName={benchmarkName} />
      {months.length > 0 && (
        <div className="mt-5 border-t border-slate-800 pt-4">
          <MonthsAheadBars rows={months} />
          <p className="mt-3 text-xs text-slate-500">
            Losing less in a falling month counts as ahead. This says how often, not by how much.
          </p>
        </div>
      )}
    </SimpleCard>
  );
}
