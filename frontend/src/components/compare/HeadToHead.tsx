import Link from "next/link";

import { SyncedRollingComparison } from "@/components/fund/SyncedRollingComparison";
import { formatNumber, formatPct } from "@/lib/format";
import type { FundDetail, IntelligenceResponse } from "@/types/fund";

export interface HeadToHeadSide {
  fund: FundDetail;
  /** Null when the backend could not work this fund out. */
  figures: IntelligenceResponse | null;
}

interface Row {
  label: string;
  value: (figures: IntelligenceResponse) => number | null;
  format: (value: number) => string;
  lowerIsBetter?: boolean;
  /** Marks the row's best fund with a "Defends better" tag. Used only on the
   * two rows where that has an unambiguous meaning (smaller fall, lower
   * downside capture). Other rows just bold and colour the higher number;
   * "better" there is closer to opinion than a tag should claim. */
  defense?: boolean;
}

const cagrRow = (window: "1y" | "3y" | "5y", label: string): Row => ({
  label,
  value: ({ returns }) => (returns.windows[window]?.available ? returns.windows[window].cagr_pct : null),
  format: (v) => formatPct(v, 1),
});

const ROWS: Row[] = [
  cagrRow("1y", "1Y CAGR"),
  cagrRow("3y", "3Y CAGR"),
  cagrRow("5y", "5Y CAGR"),
  {
    label: "Max Drawdown",
    // Negative, so the highest value is the smallest fall.
    value: ({ drawdown }) => (drawdown.available ? drawdown.max_drawdown_pct : null),
    format: (v) => formatPct(v, 1),
    defense: true,
  },
  {
    label: "Downside Capture",
    value: ({ risk }) => (risk.available ? risk.downside_capture_pct : null),
    format: (v) => `${formatNumber(v, 1)}%`,
    lowerIsBetter: true,
    defense: true,
  },
  {
    label: "Sharpe Ratio",
    value: ({ risk }) => (risk.available ? risk.sharpe_ratio : null),
    format: (v) => formatNumber(v),
  },
];

/** Position of the single best value, or null when it is shared or when any
 * fund has no figure, since the missing one might have been best. */
function leaderOf(values: (number | null)[], lowerIsBetter = false): number | null {
  if (values.length < 2 || values.some((v) => v === null)) return null;
  const known = values as number[];
  const best = lowerIsBetter ? Math.min(...known) : Math.max(...known);
  const first = known.indexOf(best);
  return known.lastIndexOf(best) === first ? first : null;
}

/** Real per-fund figures side by side. With two funds the header row sticks
 * under the site header; with more, the table scrolls sideways on a phone and
 * the row names stay in view instead. */
export function HeadToHead({ sides }: { sides: HeadToHeadSide[] }) {
  const many = sides.length > 2;
  const rolling = sides.flatMap(({ fund, figures }) =>
    figures?.rolling_3y.available ? [{ label: fund.scheme_name, distribution: figures.rolling_3y.distribution }] : [],
  );
  const labelCell = many ? "sticky left-0 z-10 bg-slate-950 w-28 sm:w-auto" : "w-2/5 sm:w-auto";

  return (
    <div className="space-y-6">
      {many && <p className="text-sm text-slate-500 sm:hidden">Swipe the table sideways to see all {sides.length} funds.</p>}
      <div
        className={`rounded-lg border border-slate-800 ${many ? "overflow-x-auto sm:overflow-visible" : ""}`}
        {...(many && { role: "region", "aria-label": "Head-to-head performance", tabIndex: 0 })}
      >
        <table className={`w-full table-fixed ${many ? (sides.length === 3 ? "min-w-[30rem]" : "min-w-[37rem]") : ""}`}>
          <thead>
            <tr className={`${many ? "sm:sticky" : "sticky"} top-16 z-20 bg-slate-950/95 backdrop-blur border-b border-slate-800 text-left align-bottom text-xs uppercase tracking-wide text-slate-500`}>
              <th className={`px-2 sm:px-4 py-3 font-medium break-words ${labelCell}`}>Head-to-Head Performance</th>
              {sides.map(({ fund }) => (
                <th key={fund.id} className="px-2 sm:px-4 py-3 font-medium text-right break-words">
                  <Link href={`/research/${fund.id}`} className="text-indigo-400 hover:text-indigo-300">
                    {fund.scheme_name}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => {
              const values = sides.map(({ figures }) => (figures ? row.value(figures) : null));
              const leader = leaderOf(values, row.lowerIsBetter);
              return (
                <tr key={row.label} className="border-b border-slate-900">
                  <th scope="row" className={`px-2 sm:px-4 py-3 text-left text-sm font-normal text-slate-400 break-words ${labelCell}`}>
                    {row.label}
                  </th>
                  {values.map((value, i) => (
                    <td
                      key={sides[i].fund.id}
                      className={`px-2 sm:px-4 py-3 text-sm text-right font-mono tabular-nums ${
                        leader === i ? "text-emerald-400 font-semibold" : "text-slate-200"
                      }`}
                    >
                      <div className="flex flex-col items-end gap-1">
                        <span>{value !== null ? row.format(value) : "N/A"}</span>
                        {row.defense && leader === i && (
                          <span className="inline-flex items-center rounded-full bg-emerald-900/60 text-emerald-300 text-[10px] px-2 py-0.5">
                            {many ? "Defends best" : "Defends better"}
                          </span>
                        )}
                      </div>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {rolling.length > 1 && (
        <div className="rounded-lg border border-slate-800 p-4">
          <h2 className="text-sm uppercase tracking-wide text-slate-500 mb-3">Rolling 3-Year Return Distribution</h2>
          <SyncedRollingComparison funds={rolling} />
        </div>
      )}
    </div>
  );
}
