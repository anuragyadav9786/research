import Link from "next/link";

import { SiteHeader } from "@/components/layout/SiteHeader";
import { ApiError, getFundScreener } from "@/lib/api";
import { formatDate, formatPct, signColorClass } from "@/lib/format";
import { plainCategory } from "@/lib/plainCategory";
import { SCREENER_PERIODS, type FundScreenerEntry, type ScreenerPeriod } from "@/types/fund";

export const metadata = {
  title: "Sort funds by growth — ThinkFin",
  description:
    "Sort mutual funds by their returns over 1 month to 5 years.",
};

const PERIOD_LABELS: Record<ScreenerPeriod, string> = {
  "1m": "1 month", "3m": "3 months", "6m": "6 months", "1y": "1 year", "3y": "3 years", "5y": "5 years",
};

function isScreenerPeriod(value: string | undefined): value is ScreenerPeriod {
  return !!value && (SCREENER_PERIODS as readonly string[]).includes(value);
}

const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";

function chipClass(active: boolean) {
  return `inline-flex min-h-10 items-center rounded-full border px-4 text-sm transition-colors ${FOCUS_RING} ${
    active
      ? "border-indigo-500 bg-indigo-500 font-semibold text-[#ffffff]"
      : "border-slate-800 bg-[var(--surface-1)] text-slate-300 hover:border-slate-700"
  }`;
}

/** The return for a period, or null when there isn't enough history for it. */
function validReturn(item: FundScreenerEntry, period: ScreenerPeriod): number | null {
  const cell = item.returns[period];
  return cell.status === "VALID" ? cell.return_pct : null;
}

/** One fund on a phone: the chosen period large, one other period for context. */
function FundCard({ item, period }: { item: FundScreenerEntry; period: ScreenerPeriod }) {
  const main = validReturn(item, period);
  const other: ScreenerPeriod = period === "3y" ? "1y" : "3y";
  const otherReturn = validReturn(item, other);
  return (
    <li>
      <Link
        href={`/research/${item.id}`}
        className={`block rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-4 shadow-sm ${FOCUS_RING}`}
      >
        <span className="flex items-start justify-between gap-3">
          <span className="font-semibold">{item.scheme_name}</span>
          {main === null ? (
            <span className="flex-none text-sm text-slate-500">Not enough history</span>
          ) : (
            <span className={`flex-none text-lg font-bold tabular-nums ${signColorClass(main)}`}>{formatPct(main)}</span>
          )}
        </span>
        <span className="mt-1 block text-sm text-slate-500">
          {plainCategory(item.category)?.label ?? item.category}
          {otherReturn !== null && (
            <>
              {" "}
              · {PERIOD_LABELS[other]}: {formatPct(otherReturn)}
              {other === "3y" && " in total"}
            </>
          )}
        </span>
      </Link>
    </li>
  );
}

export default async function FundScreenerPage({
  searchParams,
}: {
  searchParams: Promise<{ sort_by?: string; sort_dir?: string }>;
}) {
  const { sort_by, sort_dir } = await searchParams;
  // Nothing is ranked until the visitor picks a time.
  const sortBy = isScreenerPeriod(sort_by) ? sort_by : null;
  const sortDir: "asc" | "desc" = sort_dir === "asc" ? "asc" : "desc";

  let error: string | null = null;
  const screener = sortBy && (await getFundScreener(sortBy, sortDir).catch((err) => {
    error = err instanceof ApiError ? err.message : "Could not load the funds.";
    return null;
  }));

  function sortUrl(period: ScreenerPeriod, dir: "asc" | "desc") {
    return `/research/screener?sort_by=${period}&sort_dir=${dir}`;
  }
  const otherDir = sortDir === "desc" ? "asc" : "desc";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <SiteHeader active="research" />
      <main className="mx-auto max-w-6xl space-y-5 px-4 py-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Sort funds by growth</h1>
          <p className="mt-2 max-w-2xl text-slate-400">
            See which funds grew {sortDir === "desc" ? "most" : "least"} over the time you pick. Past growth does not
            tell you future growth.
          </p>
        </div>

        <nav aria-label="Time to sort by" className="flex flex-wrap gap-2">
          {SCREENER_PERIODS.map((period) => (
            <Link
              key={period}
              href={sortUrl(period, sortDir)}
              aria-current={period === sortBy ? "true" : undefined}
              className={chipClass(period === sortBy)}
            >
              {PERIOD_LABELS[period]}
            </Link>
          ))}
        </nav>

        {error && <p className="text-sm text-rose-400">{error}</p>}

        {!sortBy && <p className="rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-6">Pick a time above to see the funds.</p>}

        {sortBy && screener && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-slate-500">
              <p>
                {screener.items.length < screener.total_eligible
                  ? `First ${screener.items.length} of ${screener.total_eligible} funds that buy company shares`
                  : `${screener.total_eligible} funds that buy company shares`}
                {screener.as_of_date && <>, up to {formatDate(screener.as_of_date)}</>}. Growth over 3 and 5 years is
                the total, not per year.
              </p>
              <Link
                href={sortUrl(sortBy, otherDir)}
                className={`inline-flex min-h-10 items-center text-indigo-500 underline underline-offset-4 ${FOCUS_RING}`}
              >
                Show {otherDir === "asc" ? "lowest" : "highest"} growth first
              </Link>
            </div>

            <ul className="space-y-3 md:hidden">
              {screener.items.map((item) => (
                <FundCard key={item.id} item={item} period={sortBy} />
              ))}
            </ul>

            <div className="hidden overflow-x-auto rounded-lg border border-slate-800 bg-[var(--surface-1)] shadow-sm md:block">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-left text-sm text-slate-400">
                    <th className="px-4 py-3 font-medium">Fund</th>
                    <th className="px-4 py-3 font-medium">Category</th>
                    {SCREENER_PERIODS.map((period) => (
                      <th key={period} className="px-4 py-3 font-medium text-right">
                        <Link
                          href={sortUrl(period, sortBy === period ? otherDir : "desc")}
                          className={`hover:text-slate-300 whitespace-nowrap ${sortBy === period ? "text-indigo-400" : ""}`}
                        >
                          {PERIOD_LABELS[period]}
                          {sortBy === period && <span className="ml-1">{sortDir === "desc" ? "↓" : "↑"}</span>}
                        </Link>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {screener.items.map((item) => (
                    <tr key={item.id} className="border-b border-slate-900 last:border-0 hover:bg-slate-900/40">
                      <td className="px-4 py-3">
                        <Link href={`/research/${item.id}`} className="text-slate-200 hover:text-indigo-300">
                          {item.scheme_name}
                        </Link>
                        <div className="text-sm text-slate-500">{item.amc_name}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{plainCategory(item.category)?.label ?? item.category}</td>
                      {SCREENER_PERIODS.map((period) => {
                        const value = validReturn(item, period);
                        return (
                          <td key={period} className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                            {value === null ? (
                              <span className="text-slate-500">—</span>
                            ) : (
                              <span className={signColorClass(value)}>{formatPct(value)}</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-sm text-slate-500">{screener.disclaimer}</p>
          </>
        )}
      </main>
    </div>
  );
}
