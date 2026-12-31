import Link from "next/link";

import { CostCard } from "./CostCard";
import { FallCard } from "./FallCard";
import { LoadHistory } from "./LoadHistory";
import { MarketCard } from "./MarketCard";
import { MoneyCard } from "./MoneyCard";
import { OwnsCard } from "./OwnsCard";
import { ShortAnswer } from "./ShortAnswer";
import { SaveFundButton } from "@/components/fund/SaveFundButton";
import { ShareFundButton } from "@/components/fund/ShareFundButton";
import { ViewSwitch } from "@/components/fund/ViewSwitch";
import { ApiError, getFundPortfolio, getFundRisk } from "@/lib/api";
import { lastCalendarYears } from "@/lib/calendarYears";
import { fundImageFacts } from "@/lib/fundImage";
import { monthsAhead } from "@/lib/monthsAhead";
import { categoryTint, plainCategory } from "@/lib/plainCategory";
import { loadSimpleFigures, type SimpleFigures } from "@/lib/simpleFigures";
import type { FundDetail } from "@/types/fund";

export async function SimpleFundView({ fund, pending = false }: { fund: FundDetail; pending?: boolean }) {
  const ownsLoading = getFundPortfolio(fund.id).catch(() => null);
  let figures: SimpleFigures | null = null;
  try {
    if (!pending) figures = await loadSimpleFigures(fund.id);
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 404)) throw err;
  }
  const [portfolio, risk] = await Promise.all([
    ownsLoading,
    figures ? getFundRisk(fund.id).catch(() => null) : null,
  ]);
  const category = plainCategory(fund.category);
  const years = figures ? lastCalendarYears(figures.history.fund_points, figures.history.benchmark_points) : [];
  const since = figures?.history.fund_points[0]?.date ?? null;

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/research" className="text-sm text-slate-500 hover:text-slate-300">
          ← All funds
        </Link>
        <ViewSwitch path={`/research/${fund.id}`} view="simple" />
      </div>

      <div>
        {category && (
          <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${categoryTint(fund.category)}`}>{category.label}</span>
        )}
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{fund.scheme_name}</h1>
        {category && <p className="text-slate-400">{category.description}</p>}
        <div className="mt-3 flex flex-wrap gap-3">
          <SaveFundButton fund={{ id: fund.id, name: fund.scheme_name, category: fund.category }} />
          <ShareFundButton facts={fundImageFacts(fund, portfolio)} />
        </div>
      </div>

      {pending ? (
        <LoadHistory fundId={fund.id} />
      ) : figures ? (
        <>
          <ShortAnswer
            once={figures.once}
            years={years}
            amfiReturns={fund.amfi_returns}
            drawdown={figures.drawdown}
            since={since}
          />
          <MoneyCard once={figures.once} monthly={figures.monthly} />
          <div className="grid gap-5 md:grid-cols-2">
            <MarketCard
              years={years}
              benchmarkName={figures.history.benchmark_name}
              amfiReturns={fund.amfi_returns}
              months={monthsAhead(risk)}
            />
            <FallCard drawdown={figures.drawdown} since={since} />
          </div>
        </>
      ) : (
        <p className="rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-6 text-slate-400">
          We do not have figures for this fund.
        </p>
      )}

      <CostCard fees={fund.fees ?? null} />
      <OwnsCard portfolio={portfolio} />

      <div className="flex flex-wrap justify-center gap-3">
        <Link href={`/research/${fund.id}?view=detailed`} className="rounded-full bg-[var(--foreground)] px-6 py-3 font-semibold text-[#ffffff]">
          See the detailed view
        </Link>
        <Link href={`/research/compare?a=${fund.id}`} className="rounded-full border border-slate-700 px-6 py-3 font-semibold">
          Compare with another fund
        </Link>
      </div>
      <p className="text-center text-xs text-slate-500">Information, not investment advice.</p>
    </main>
  );
}
