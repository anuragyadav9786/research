import Link from "next/link";
import { PieChart } from "lucide-react";

import { ClosedSections } from "./ClosedSections";
import { FundFacts } from "./FundFacts";
import { FundGraph } from "./FundGraph";
import { LiveThroughIt } from "./LiveThroughIt";
import { MonthCalendar } from "./MonthCalendar";
import { LoadHistory } from "@/components/fund/LoadHistory";
import { SaveFundButton } from "@/components/fund/SaveFundButton";
import { ShareFundButton } from "@/components/fund/ShareFundButton";
import { ApiError, getFundNavHistory } from "@/lib/api";
import { benchmarkSpan, prepareFundGraph } from "@/lib/fundGraph";
import { fundImageFacts } from "@/lib/fundImage";
import type { GraphView } from "@/lib/fundShare";
import type { FundDetail, NavHistoryResponse } from "@/types/fund";

/** "Nifty 500" for "Nifty 500 TRI". Names made of several indexes are too
 * long to sit beside a figure. */
function shortBenchmark(name: string | null): string {
  const short = name?.replace(/ (TRI|Index)$/i, "") ?? "";
  return short && short.length <= 30 ? short : "benchmark";
}

/** The whole fund page: one graph, the figures for its months, the same
 * months as a calendar and as something to live through, and a few facts. */
export async function FundView({ fund, pending, opening }: { fund: FundDetail; pending: boolean; opening: Partial<GraphView> }) {
  let history: NavHistoryResponse | null = null;
  try {
    if (!pending) history = await getFundNavHistory(fund.id);
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 404)) throw err;
  }
  const data = history && prepareFundGraph(history);
  const benchmark = history?.benchmark_name ?? fund.benchmark_name;
  const hasBenchmark = data !== null && benchmarkSpan(data.months) !== null;
  const firstPrice = history?.fund_points.reduce<string | null>((first, { date }) => (first && first < date ? first : date), null) ?? null;
  const hasMonths = data !== null && data.months.length > 0;

  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-7">
      <Link href="/research" className="block w-fit text-sm text-slate-500 hover:text-slate-300">
        ← All funds
      </Link>
      <div className="flex items-start justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{fund.scheme_name}</h1>
        <div className="flex gap-2">
          <SaveFundButton fund={{ id: fund.id, name: fund.scheme_name, category: fund.category }} />
          <ShareFundButton facts={fundImageFacts(fund, benchmark)} />
        </div>
      </div>
      {hasMonths && (
        <Link
          href={`/portfolio/build?add=${fund.id}`}
          prefetch={false}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-700 bg-[var(--surface-1)] px-5 text-sm font-semibold hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <PieChart aria-hidden="true" className="h-4 w-4 text-indigo-500" />
          Add to a portfolio
        </Link>
      )}

      {pending ? (
        <LoadHistory fundId={fund.id} />
      ) : hasMonths ? (
        <FundGraph data={data} benchmark={shortBenchmark(benchmark)} opening={opening} />
      ) : (
        <p className="rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-6 text-slate-400">
          {history && history.fund_points.length > 0
            ? "This fund is too new to show. The graph starts once it has prices for one full month."
            : "We do not have figures for this fund."}
        </p>
      )}

      {hasMonths && (
        <>
          <MonthCalendar months={data.months} />
          <LiveThroughIt months={data.months} what="this fund" />
        </>
      )}
      <FundFacts fund={fund} benchmark={benchmark} data={data} hasBenchmark={hasBenchmark} firstPrice={firstPrice} />
      {hasMonths && <ClosedSections data={data} benchmark={hasBenchmark ? benchmark : null} />}
      <p className="text-sm text-slate-400">Past returns do not tell you future returns.</p>
    </main>
  );
}
