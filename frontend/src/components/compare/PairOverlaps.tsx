import Link from "next/link";

import type { FundPair } from "./AlikePairsCard";
import { comparePath } from "@/lib/compareFunds";
import { formatNumber } from "@/lib/format";

/** Overlap of each two of the chosen funds; the full holdings and sector
 * tables are on the two-fund comparison that every pair links to. */
export function PairOverlaps({ pairs }: { pairs: FundPair[] }) {
  const disclaimer = pairs.find((p) => p.overlap)?.overlap?.disclaimer;
  return (
    <section>
      <h2 className="text-sm uppercase tracking-wide text-slate-500 mb-3">Portfolio Overlap, Pair by Pair</h2>
      <ul className="divide-y divide-slate-800 rounded-lg border border-slate-800">
        {pairs.map(({ funds: [first, second], overlap }) => (
          <li key={`${first.id}-${second.id}`} className="space-y-3 p-4">
            <Link
              href={comparePath([first.id, second.id])}
              className="block break-words text-sm font-semibold text-indigo-400 hover:text-indigo-300"
            >
              {first.scheme_name} ↔ {second.scheme_name}
            </Link>
            {overlap?.available ? (
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Weighted Overlap", `${formatNumber(overlap.weighted_overlap_pct, 1)}%`],
                  ["Sector Overlap", `${formatNumber(overlap.sector_overlap_pct, 1)}%`],
                  ["Common Holdings", overlap.common_securities_count],
                  [
                    "Return Correlation",
                    overlap.return_correlation !== null ? formatNumber(overlap.return_correlation, 2) : "N/A",
                  ],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-slate-500">{label}</dt>
                    <dd className="font-semibold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-slate-500">
                {!overlap
                  ? "Could not load overlap data."
                  : overlap.reason === "no_holdings_data"
                    ? "One or both funds have no disclosed portfolio holdings yet."
                    : "Overlap data is not available for this pair."}
              </p>
            )}
          </li>
        ))}
      </ul>
      {disclaimer && <p className="mt-3 text-xs text-slate-600">{disclaimer}</p>}
    </section>
  );
}
