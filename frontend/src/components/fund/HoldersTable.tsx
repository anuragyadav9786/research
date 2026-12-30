import Link from "next/link";

import { formatDate, formatNumber } from "@/lib/format";
import type { HolderRow } from "@/types/security";

export function HoldersTable({ holders }: { holders: HolderRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[var(--surface-1)] shadow-sm">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-800 text-left text-sm text-slate-400">
            <th className="px-4 py-2 font-medium">Scheme</th>
            <th className="hidden px-4 py-2 font-medium sm:table-cell">AMC</th>
            <th className="hidden px-4 py-2 font-medium sm:table-cell">As Of</th>
            <th className="px-4 py-2 font-medium text-right">Weight</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800">
          {holders.map((h) => (
            <tr key={h.scheme_id} className="hover:bg-slate-900 transition-colors">
              <td className="px-4 py-2">
                <Link href={`/research/${h.scheme_id}`} className="hover:text-indigo-400">
                  {h.scheme_name}
                </Link>
                <span className="block text-slate-500 sm:hidden">
                  {h.amc_name} · {formatDate(h.as_of_date)}
                </span>
              </td>
              <td className="hidden px-4 py-2 text-slate-400 sm:table-cell">{h.amc_name}</td>
              <td className="hidden px-4 py-2 text-slate-400 sm:table-cell">{formatDate(h.as_of_date)}</td>
              <td className="px-4 py-2 text-right font-medium">{formatNumber(h.weight_pct, 2)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
