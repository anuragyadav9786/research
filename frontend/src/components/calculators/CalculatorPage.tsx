import type { ReactNode } from "react";
import Link from "next/link";

import { SiteHeader } from "@/components/layout/SiteHeader";
import { CALCULATORS, type CalculatorPath } from "@/lib/calculators";

/** The 15-year column is left out on phones, where five do not fit. */
const phoneHidden = (column: number) => (column === 3 ? "hidden sm:table-cell" : "");

/** Shared frame: title, the calculator, a ready-made table of answers, how
 * the sum is done, and links to the other calculators. */
export function CalculatorPage({
  path,
  title,
  intro,
  calculator,
  tableTitle,
  tableHead,
  tableRows,
  tableNote,
  how,
}: {
  path: CalculatorPath;
  title: string;
  intro: string;
  calculator: ReactNode;
  tableTitle: string;
  tableHead: string[];
  tableRows: string[][];
  tableNote: string;
  how: string;
}) {
  return (
    <div className="min-h-screen bg-[var(--canvas)] text-white">
      <SiteHeader active="calculators" />
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:py-10">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mt-1 text-slate-400">{intro}</p>
        </div>

        {calculator}

        <section>
          <h2 className="text-xl font-semibold">{tableTitle}</h2>
          <div className="mt-3 overflow-x-auto rounded-2xl border border-slate-800 bg-[var(--surface-1)]">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-500">
                  {tableHead.map((head, i) => (
                    <th key={head} scope="col" className={`whitespace-nowrap px-2.5 py-3 font-medium sm:px-5 ${i === 0 ? "text-left" : "text-right"} ${phoneHidden(i)}`}>
                      {head}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 border-t border-slate-800 tabular-nums">
                {tableRows.map(([first, ...rest]) => (
                  <tr key={first}>
                    <th scope="row" className="whitespace-nowrap px-2.5 py-3 text-left font-semibold sm:px-5">{first}</th>
                    {rest.map((cell, i) => (
                      <td key={i} className={`whitespace-nowrap px-2.5 py-3 text-right sm:px-5 ${phoneHidden(i + 1)}`}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-sm text-slate-400">{tableNote}</p>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-6">
          <h2 className="text-lg font-semibold">How we work it out</h2>
          <p className="mt-1 text-slate-300">{how}</p>
        </section>

        <nav aria-label="More calculators" className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
          {CALCULATORS.filter((c) => c.path !== path).map((c) => (
            <Link key={c.path} href={c.path} className="rounded-sm text-indigo-500 underline underline-offset-4 hover:text-indigo-700">
              {c.title}
            </Link>
          ))}
          <Link href="/research" className="rounded-sm text-indigo-500 underline underline-offset-4 hover:text-indigo-700">
            See how real funds have done
          </Link>
        </nav>
        <p className="text-xs text-slate-500">General information, not investment advice.</p>
      </main>
    </div>
  );
}
