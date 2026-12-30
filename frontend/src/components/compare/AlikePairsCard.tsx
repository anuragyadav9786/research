import Link from "next/link";

import { SimpleCard } from "@/components/fund/simple/SimpleCard";
import { comparePath } from "@/lib/compareFunds";
import { alikeResult } from "@/lib/fundOverlap";
import { sharePct } from "@/lib/plainHoldings";
import type { FundDetail } from "@/types/fund";
import type { OverlapResponse } from "@/types/overlap";

export interface FundPair {
  funds: [FundDetail, FundDetail];
  overlap: OverlapResponse | null;
}

/** How much each two of the chosen funds share, most alike first. */
export function AlikePairsCard({ pairs }: { pairs: FundPair[] }) {
  const rows = pairs
    .map(({ funds, overlap }) => ({ funds, result: alikeResult(overlap, funds) }))
    .sort((x, y) => (y.result.pct ?? -1) - (x.result.pct ?? -1));

  return (
    <SimpleCard title="How alike are these funds?" subtitle="How much of their money is in the same investments, two funds at a time">
      <ul className="mt-4 divide-y divide-slate-800">
        {rows.map(({ funds, result }) => (
          <li key={`${funds[0].id}-${funds[1].id}`} className="py-4 first:pt-0 last:pb-0">
            <div className="flex items-start justify-between gap-4">
              <p className="min-w-0 break-words text-sm font-semibold">
                {funds[0].scheme_name} <span className="font-normal text-slate-400">and</span> {funds[1].scheme_name}
              </p>
              {result.pct !== null && <p className="text-2xl font-bold tabular-nums">{sharePct(result.pct)}</p>}
            </div>
            {result.pct !== null && (
              <div className="mt-2 h-3 rounded-full bg-slate-800" aria-hidden>
                <div className="h-3 rounded-full bg-indigo-500" style={{ width: `${Math.min(100, result.pct)}%` }} />
              </div>
            )}
            <p className="mt-2 text-sm text-slate-400">{result.text}</p>
            {result.pct !== null && result.pct > 0 && (
              <Link
                href={comparePath([funds[0].id, funds[1].id])}
                className="mt-1 inline-block py-1 text-sm font-semibold text-indigo-400 hover:text-indigo-300"
              >
                See what they share
              </Link>
            )}
          </li>
        ))}
      </ul>
    </SimpleCard>
  );
}
