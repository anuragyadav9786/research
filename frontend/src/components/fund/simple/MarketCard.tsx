import { SimpleCard } from "./SimpleCard";
import type { YearComparison } from "@/lib/calendarYears";

const BAR_AREA_PX = 120;
const LABEL_PX = 20;

function verdict(years: YearComparison[]): string {
  const wins = years.filter((y) => y.fundPct > y.marketPct).length;
  const total = years.length;
  if (total === 1) return wins ? `Yes, in ${years[0].year}` : `No, not in ${years[0].year}`;
  if (wins === total) return `Yes, in each of the last ${total} years`;
  if (wins === 0) return `No, not in any of the last ${total} years`;
  return `In ${wins} of the last ${total} years`;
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

export function MarketCard({ years, benchmarkName }: { years: YearComparison[]; benchmarkName: string | null }) {
  if (years.length === 0) {
    return (
      <SimpleCard title="Better than the market?" subtitle="We cannot compare this yet">
        <p className="mt-4 text-sm text-slate-400">
          We do not have enough market figures for this fund to compare full years.
        </p>
      </SimpleCard>
    );
  }
  const all = years.flatMap((y) => [y.fundPct, y.marketPct]);
  const best = Math.max(0, ...all);
  const worst = Math.max(0, ...all.map((pct) => -pct));
  const pxPerPct = BAR_AREA_PX / Math.max(1, best + worst);
  const shared = {
    pxPerPct,
    gainRoom: Math.max(3, best * pxPerPct),
    lossRoom: worst > 0 ? worst * pxPerPct + LABEL_PX : 0,
  };
  return (
    <SimpleCard title="Better than the market?" subtitle={verdict(years)}>
      <div className="mt-4 flex justify-around">
        {years.map((y) => (
          <div key={y.year} className="flex flex-col items-center gap-2">
            <div className="flex gap-1">
              <Bar pct={y.fundPct} {...shared} colour={FUND_COLOUR} label={`This fund in ${y.year}`} />
              <Bar pct={y.marketPct} {...shared} colour={MARKET_COLOUR} label={`Market in ${y.year}`} />
            </div>
            <div className="text-sm text-slate-400">{y.year}</div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm text-slate-400">
        <span style={{ color: FUND_COLOUR }}>■</span> This fund &nbsp; <span style={{ color: MARKET_COLOUR }}>■</span> Market
        {benchmarkName && <> ({benchmarkName})</>}
      </p>
    </SimpleCard>
  );
}
