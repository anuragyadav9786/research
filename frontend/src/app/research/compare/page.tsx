import Link from "next/link";
import { cookies } from "next/headers";

import { SiteHeader } from "@/components/layout/SiteHeader";
import { Disclosure } from "@/components/fund/Disclosure";
import { ViewSwitch } from "@/components/fund/ViewSwitch";
import type { FundPair } from "@/components/compare/AlikePairsCard";
import { ComparePicker } from "@/components/compare/ComparePicker";
import { HeadToHead, type HeadToHeadSide } from "@/components/compare/HeadToHead";
import { PairOverlaps } from "@/components/compare/PairOverlaps";
import { SimpleCompare, type CompareSide } from "@/components/compare/SimpleCompare";
import { ApiError, getFund, getFundIntelligence, getFundOverlap } from "@/lib/api";
import { comparedIds, comparePath, loadInTwos, pairsOf, type CompareParams } from "@/lib/compareFunds";
import { formatDate, formatNumber } from "@/lib/format";
import { plainCategory } from "@/lib/plainCategory";
import { loadSimpleFigures } from "@/lib/simpleFigures";
import { asViewMode, VIEW_COOKIE } from "@/lib/viewMode";
import type { FundDetail } from "@/types/fund";

const OVERLAP_LABELS: Record<string, string> = {
  low_overlap: "Low Overlap",
  moderate_overlap: "Moderate Overlap",
  high_overlap: "High Overlap",
};

export const metadata = {
  title: "Compare Funds — ThinkFin",
  description:
    "Put two, three or four mutual funds side by side: growth, falls, and how many of the same shares they own.",
};

const kindOf = (fund: FundDetail) => plainCategory(fund.category)?.label ?? fund.category;

async function findFund(id: number): Promise<FundDetail | null> {
  return getFund(id).catch((err) => {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  });
}

/** Asked for only after each fund's own figures, which download any missing
 * price history first. */
async function loadPairs(funds: FundDetail[]): Promise<FundPair[]> {
  return Promise.all(
    pairsOf(funds).map(async (pair) => ({
      funds: pair,
      overlap: await getFundOverlap(pair[0].id, pair[1].id).catch(() => null),
    })),
  );
}

export default async function CompareFundsPage({
  searchParams,
}: {
  searchParams: Promise<CompareParams & { view?: string }>;
}) {
  const params = await searchParams;
  const view = asViewMode(params.view) ?? asViewMode((await cookies()).get(VIEW_COOKIE)?.value) ?? "simple";

  const funds = (await Promise.all(comparedIds(params).map(findFund))).filter((fund) => fund !== null);
  const ready = funds.length >= 2;

  let detailedSides: HeadToHeadSide[] = [];
  let simpleSides: CompareSide[] = [];
  let pairs: FundPair[] = [];

  if (ready && view === "detailed") {
    // getFundIntelligence bundles returns/risk/rolling(3y)/drawdown into one
    // call per fund. A fund it cannot work out shows N/A in every row.
    detailedSides = await loadInTwos(funds, async (fund) => ({
      fund,
      figures: await getFundIntelligence(fund.id).catch(() => null),
    }));
    pairs = await loadPairs(funds);
  } else if (ready) {
    const loaded = await loadInTwos(funds, async (fund) => ({
      fund,
      figures: await loadSimpleFigures(fund.id).catch(() => null),
    }));
    simpleSides = loaded.flatMap(({ fund, figures }) => (figures ? [{ fund, figures }] : []));
    if (simpleSides.length >= 2) pairs = await loadPairs(simpleSides.map((side) => side.fund));
  }

  const withoutFigures = ready && view === "simple" ? funds.filter((f) => !simpleSides.some((s) => s.fund.id === f.id)) : [];
  const overlap = view === "detailed" && pairs.length === 1 ? pairs[0].overlap : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <SiteHeader active="compare" />

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Compare funds</h1>
            <p className="mt-1 text-slate-400">See two, three or four side by side.</p>
          </div>
          {ready && <ViewSwitch path={comparePath(funds.map((f) => f.id))} view={view} />}
        </div>

        {/* Keyed by the chosen funds so the boxes refresh when the address changes. */}
        <ComparePicker
          key={funds.map((f) => f.id).join("-")}
          initial={funds.map((f) => ({ id: f.id, name: f.scheme_name }))}
        />

        {ready && new Set(funds.map(kindOf)).size > 1 && (
          <div className="rounded-2xl bg-amber-900 px-5 py-4 text-sm">
            <p>
              <b>These are different kinds of fund.</b> They can carry different risks, so a higher figure does not by
              itself make one better.
            </p>
            <ul className="mt-2 space-y-1">
              {funds.map((fund) => (
                <li key={fund.id}>
                  {fund.scheme_name}: {kindOf(fund)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {withoutFigures.length > 0 && (
          <p className="text-slate-400">
            We do not have figures for {withoutFigures.map((f) => f.scheme_name).join(" or ")}.
          </p>
        )}

        {simpleSides.length >= 2 && <SimpleCompare sides={simpleSides} pairs={pairs} />}

        {detailedSides.some((side) => side.figures) && <HeadToHead sides={detailedSides} />}

        {view === "detailed" && pairs.length > 1 && <PairOverlaps pairs={pairs} />}

        {view === "detailed" && pairs.length === 1 && !overlap && (
          <p className="text-sm text-rose-400">Could not load overlap data.</p>
        )}

        {overlap && overlap.available && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg border border-slate-800 p-4">
                <div className="text-xs uppercase tracking-wide text-slate-500">Weighted Overlap</div>
                <div className="text-lg font-semibold mt-1">{formatNumber(overlap.weighted_overlap_pct, 1)}%</div>
                <div className="text-xs text-slate-500 mt-1">
                  {overlap.overlap_label ? OVERLAP_LABELS[overlap.overlap_label] ?? overlap.overlap_label : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 p-4">
                <div className="text-xs uppercase tracking-wide text-slate-500">Sector Overlap</div>
                <div className="text-lg font-semibold mt-1">{formatNumber(overlap.sector_overlap_pct, 1)}%</div>
              </div>
              <div className="rounded-lg border border-slate-800 p-4">
                <div className="text-xs uppercase tracking-wide text-slate-500">Common Holdings</div>
                <div className="text-lg font-semibold mt-1">{overlap.common_securities_count}</div>
                <div className="text-xs text-slate-500 mt-1">
                  {overlap.only_in_a_count} only in A · {overlap.only_in_b_count} only in B
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 p-4">
                <div className="text-xs uppercase tracking-wide text-slate-500">Return Correlation</div>
                <div className="text-lg font-semibold mt-1">
                  {overlap.return_correlation !== null ? formatNumber(overlap.return_correlation, 2) : "N/A"}
                </div>
              </div>
            </div>

            <p className="text-sm text-slate-300">
              <Link href={`/research/${overlap.fund_a.id}`} className="text-indigo-400 hover:text-indigo-300">
                {overlap.fund_a.scheme_name}
              </Link>{" "}
              ↔{" "}
              <Link href={`/research/${overlap.fund_b.id}`} className="text-indigo-400 hover:text-indigo-300">
                {overlap.fund_b.scheme_name}
              </Link>
              : {formatNumber(overlap.weighted_overlap_pct, 1)}% overlap.{" "}
              {overlap.common_securities_count > 0
                ? `They share ${overlap.common_securities_count} underlying holding${overlap.common_securities_count === 1 ? "" : "s"}, weighted by how much of each fund's disclosed portfolio those holdings represent.`
                : "They share no disclosed holdings in common."}
            </p>

            <Disclosure label="What does this mean?">
              <p className="text-sm text-slate-400">
                Portfolio Overlap measures how much of two funds&rsquo; underlying holdings are the same companies,
                weighted by position size in each fund. High overlap means holding both funds gives you less real
                diversification than owning two different funds would suggest — you&rsquo;re more exposed to the
                same set of companies than the fund count implies.
              </p>
            </Disclosure>

            <p className="text-xs text-slate-500">
              <Link href={`/research/${overlap.fund_a.id}`} className="text-indigo-500 hover:text-indigo-600">
                {overlap.fund_a.scheme_name}
              </Link>{" "}
              (holdings as of {formatDate(overlap.as_of_date_a)}) vs.{" "}
              <Link href={`/research/${overlap.fund_b.id}`} className="text-indigo-500 hover:text-indigo-600">
                {overlap.fund_b.scheme_name}
              </Link>{" "}
              (holdings as of {formatDate(overlap.as_of_date_b)})
            </p>

            {overlap.common_holdings.length > 0 && (
              <div>
                <h2 className="text-sm uppercase tracking-wide text-slate-500 mb-3">Common Holdings</h2>
                <div className="overflow-x-auto rounded-lg border border-slate-800">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-2 font-medium">Security</th>
                        <th className="px-4 py-2 font-medium text-right">Weight in A</th>
                        <th className="px-4 py-2 font-medium text-right">Weight in B</th>
                        <th className="px-4 py-2 font-medium text-right">Shared</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {overlap.common_holdings.map((h) => (
                        <tr key={h.security_name}>
                          <td className="px-4 py-2">{h.security_name}</td>
                          <td className="px-4 py-2 text-right text-slate-400">{formatNumber(h.weight_a, 2)}%</td>
                          <td className="px-4 py-2 text-right text-slate-400">{formatNumber(h.weight_b, 2)}%</td>
                          <td className="px-4 py-2 text-right font-medium">{formatNumber(h.min_weight, 2)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div>
              <h2 className="text-sm uppercase tracking-wide text-slate-500 mb-3">Sector Overlap</h2>
              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-2 font-medium">Sector</th>
                      <th className="px-4 py-2 font-medium text-right">Weight in A</th>
                      <th className="px-4 py-2 font-medium text-right">Weight in B</th>
                      <th className="px-4 py-2 font-medium text-right">Shared</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {overlap.sector_detail.map((s) => (
                      <tr key={s.sector}>
                        <td className="px-4 py-2">{s.sector.replace(/^Sample: /, "")}</td>
                        <td className="px-4 py-2 text-right text-slate-400">{formatNumber(s.weight_a, 2)}%</td>
                        <td className="px-4 py-2 text-right text-slate-400">{formatNumber(s.weight_b, 2)}%</td>
                        <td className="px-4 py-2 text-right font-medium">{formatNumber(s.min_weight, 2)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <p className="text-xs text-slate-600 border-t border-slate-900 pt-4">{overlap.disclaimer}</p>
          </div>
        )}

        {overlap && !overlap.available && (
          <p className="text-sm text-slate-500">
            {overlap.reason === "no_holdings_data"
              ? "One or both funds have no disclosed portfolio holdings yet."
              : "Overlap data is not available for this pair."}
          </p>
        )}

        {ready && <p className="text-center text-xs text-slate-500">Research information, not investment advice.</p>}
      </main>
    </div>
  );
}
