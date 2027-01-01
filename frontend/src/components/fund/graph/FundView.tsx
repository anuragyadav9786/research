import Link from "next/link";

import { ClosedSections } from "./ClosedSections";
import { FundFacts } from "./FundFacts";
import { FundGraph } from "./FundGraph";
import { LoadHistory } from "@/components/fund/LoadHistory";
import { SaveFundButton } from "@/components/fund/SaveFundButton";
import { ShareFundButton } from "@/components/fund/ShareFundButton";
import { ApiError, getFundNavHistory, getFundPortfolio } from "@/lib/api";
import { benchmarkSpan, prepareFundGraph } from "@/lib/fundGraph";
import { fundImageFacts } from "@/lib/fundImage";
import type { FundDetail, NavHistoryResponse } from "@/types/fund";

/** "Nifty 500" for "Nifty 500 TRI". Names made of several indexes are too
 * long to sit beside a figure. */
function shortBenchmark(name: string | null): string {
  const short = name?.replace(/ (TRI|Index)$/i, "") ?? "";
  return short && short.length <= 30 ? short : "benchmark";
}

/** The whole fund page: one graph, the figures for its months, a few facts. */
export async function FundView({ fund, pending }: { fund: FundDetail; pending: boolean }) {
  // Only the shared picture uses what the fund owns.
  const portfolioLoading = getFundPortfolio(fund.id).catch(() => null);
  let history: NavHistoryResponse | null = null;
  try {
    if (!pending) history = await getFundNavHistory(fund.id);
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 404)) throw err;
  }
  const portfolio = await portfolioLoading;
  const data = history && prepareFundGraph(history);
  const benchmark = history?.benchmark_name ?? fund.benchmark_name;
  const hasBenchmark = data !== null && benchmarkSpan(data.months) !== null;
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
          <ShareFundButton facts={fundImageFacts(fund, portfolio)} />
        </div>
      </div>

      {pending ? (
        <LoadHistory fundId={fund.id} />
      ) : hasMonths ? (
        <FundGraph data={data} benchmark={shortBenchmark(benchmark)} />
      ) : (
        <p className="rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-6 text-slate-400">
          {history && history.fund_points.length > 0
            ? "This fund is too new to show. The graph starts once it has prices for one full month."
            : "We do not have figures for this fund."}
        </p>
      )}

      <FundFacts fund={fund} benchmark={benchmark} data={data} hasBenchmark={hasBenchmark} />
      {hasMonths && <ClosedSections data={data} benchmark={hasBenchmark ? benchmark : null} />}
      <p className="text-sm text-slate-400">Past returns do not tell you future returns.</p>
    </main>
  );
}
