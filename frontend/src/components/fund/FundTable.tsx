import Link from "next/link";

import { EXAMPLE_AMOUNT } from "@/lib/constants";
import { formatRupees } from "@/lib/format";
import { plainCategory } from "@/lib/plainCategory";
import type { FundListItem } from "@/types/fund";

function yearly(pct: number): string {
  // Rounded first, so a tiny fall does not read "-0.0%".
  const rounded = Math.round(pct * 10) / 10 || 0;
  return `${rounded.toFixed(1)}%`;
}

/** An answer kept from before these figures existed has neither of them. */
function NotKnown() {
  return (
    <span className="font-normal text-slate-500">
      <span aria-hidden="true">–</span>
      <span className="sr-only">Not known</span>
    </span>
  );
}

const FIGURE = "py-3.5 pl-3 text-right font-semibold tabular-nums sm:pl-6";

/** The fund list. What each figure means is said once, at the top. The fund
 * house is left out because nearly every fund's name begins with it, and the two parts of the
 * yearly cost are on the fund's own page. */
export function FundTable({ funds }: { funds: FundListItem[] }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-[var(--surface-1)] px-4 sm:px-6">
      <table className="w-full">
        <thead>
          <tr className="border-b border-slate-800 align-bottom text-xs text-slate-400 sm:text-sm">
            <th scope="col" className="py-3 text-left font-normal">Fund</th>
            <th scope="col" className="w-20 py-3 pl-3 text-right font-normal sm:w-56 sm:pl-6">Growth a year, last 3 years</th>
            <th scope="col" className="w-20 py-3 pl-3 text-right font-normal sm:w-40 sm:pl-6">Yearly cost on {formatRupees(EXAMPLE_AMOUNT)}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800">
          {funds.map((fund) => (
            <tr key={fund.id} className="group relative">
              <th scope="row" className="py-3.5 text-left font-normal">
                {/* The link covers the whole row. */}
                <Link
                  href={`/research/${fund.id}`}
                  className="font-semibold after:absolute after:inset-0 group-hover:text-indigo-500 focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-indigo-500"
                >
                  {fund.scheme_name}
                </Link>
                <span className="block text-sm text-slate-400">{plainCategory(fund.category)?.label ?? fund.category}</span>
              </th>
              <td className={`${FIGURE} ${(fund.growth_3y_pct ?? 0) < 0 ? "text-rose-400" : "text-emerald-400"}`}>
                {fund.growth_3y_pct == null ? <NotKnown /> : yearly(fund.growth_3y_pct)}
              </td>
              <td className={FIGURE}>{fund.fee_pct == null ? <NotKnown /> : formatRupees((EXAMPLE_AMOUNT * fund.fee_pct) / 100)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
