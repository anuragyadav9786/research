import Link from "next/link";

import { FallCard } from "./FallCard";
import { MarketCard } from "./MarketCard";
import { MoneyCard } from "./MoneyCard";
import { ViewSwitch } from "@/components/fund/ViewSwitch";
import { ApiError, getFundDrawdown, getFundInvestmentValue, getFundNavHistory } from "@/lib/api";
import { lastCalendarYears } from "@/lib/calendarYears";
import { plainCategory } from "@/lib/plainCategory";
import type { FundDetail } from "@/types/fund";

async function loadFigures(fundId: number) {
  // Awaited on its own first: it triggers the one-time history download for
  // a fund nobody has opened before (see the note in the detailed view).
  const history = await getFundNavHistory(fundId);
  const [once, monthly, drawdown] = await Promise.all([
    getFundInvestmentValue(fundId, { lumpsum: 10000 }),
    getFundInvestmentValue(fundId, { sip_amount: 1000, sip_frequency: "monthly" }),
    getFundDrawdown(fundId),
  ]);
  return { history, once, monthly, drawdown };
}

export async function SimpleFundView({ fund }: { fund: FundDetail }) {
  let figures: Awaited<ReturnType<typeof loadFigures>> | null = null;
  try {
    figures = await loadFigures(fund.id);
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 404)) throw err;
  }
  const category = plainCategory(fund.category);

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/research" className="text-sm text-slate-500 hover:text-slate-300">
          ← All funds
        </Link>
        <ViewSwitch fundId={fund.id} view="simple" />
      </div>

      <div>
        {category && (
          <span className="inline-block rounded-full bg-amber-900 px-3 py-1 text-sm font-semibold">{category.label}</span>
        )}
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{fund.scheme_name}</h1>
        {category && <p className="text-slate-400">{category.description}</p>}
      </div>

      {figures ? (
        <>
          <MoneyCard once={figures.once} monthly={figures.monthly} />
          <div className="grid gap-5 md:grid-cols-2">
            <MarketCard
              years={lastCalendarYears(figures.history.fund_points, figures.history.benchmark_points)}
              benchmarkName={figures.history.benchmark_name}
            />
            <FallCard drawdown={figures.drawdown} since={figures.history.fund_points[0]?.date ?? null} />
          </div>
        </>
      ) : (
        <p className="rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-6 text-slate-400">
          We do not have figures for this fund.
        </p>
      )}

      <div className="flex flex-wrap justify-center gap-3">
        <Link href={`/research/${fund.id}?view=detailed`} className="rounded-full bg-[var(--foreground)] px-6 py-3 font-semibold text-[#ffffff]">
          See the detailed view
        </Link>
        <Link href={`/research/compare?a=${fund.id}`} className="rounded-full border border-slate-700 px-6 py-3 font-semibold">
          Compare with another fund
        </Link>
      </div>
      <p className="text-center text-xs text-slate-500">Research information, not investment advice.</p>
    </main>
  );
}
