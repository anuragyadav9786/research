import Link from "next/link";

import { SiteHeader } from "@/components/layout/SiteHeader";
import { FundFilters } from "@/components/fund/FundFilters";
import { FundTable } from "@/components/fund/FundTable";
import { ExploreResearchFilters } from "@/components/fund/ExploreResearchFilters";
import { ApiError, countFunds, getCategories, getDiscoveredFunds, getDiscoveryFilters, listFunds } from "@/lib/api";
import { MAX_FEES, MIN_GROWTHS, pickFigure } from "@/lib/fundFilters";
import { kindPage } from "@/lib/fundKinds";
import { plainCategory } from "@/lib/plainCategory";

export const metadata = {
  title: "Find a fund — ThinkFin",
  description:
    "Search every Direct Growth mutual fund in India by name, fund house or kind, and see how it has done in plain words.",
};

const PAGE_SIZE = 50;

const SORTS = ["growth", "fee"];

export default async function ResearchPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    category?: string;
    group?: string;
    sub?: string;
    amc?: string;
    page?: string;
    discover?: string;
    sort?: string;
    growth?: string;
    fee?: string;
  }>;
}) {
  const { search, category, group, sub, amc, page: pageParam, discover, sort: sortParam, growth, fee } = await searchParams;
  const minGrowth = pickFigure(MIN_GROWTHS, growth);
  const maxFee = pickFigure(MAX_FEES, fee);
  const page = Math.max(1, Number(pageParam) || 1);

  const sort = SORTS.find((key) => key === sortParam);

  const { filters: discoveryFilters } = await getDiscoveryFilters().catch(() => ({ filters: [] }));

  const { groups } = await getCategories().catch(() => ({ groups: [] }));

  const plainLabel = (raw: string) => plainCategory(raw)?.label ?? raw;

  // Discover mode is a separate view from the search/category/amc listing
  // below — its results (DiscoverFundsResponse) carry a different shape
  // (a metric_label/metric_value per fund, the "why it's here" evidence)
  // than a plain FundSummary, so the two aren't merged into one list.
  let discoverError: string | null = null;
  const discovered = discover
    ? await getDiscoveredFunds(discover).catch((err) => {
        discoverError = err instanceof ApiError ? err.message : "Could not load this research filter.";
        return null;
      })
    : null;

  const { items: funds, has_more: hasMore } = discover
    ? { items: [], has_more: false }
    : await listFunds({
        search,
        category,
        group,
        sub_category: sub,
        amc,
        min_growth: minGrowth,
        max_fee: maxFee,
        sort,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      });

  // The total is a nicety: the list still shows if counting fails.
  const total = discover
    ? null
    : await countFunds({ search, category, group, sub_category: sub, amc, min_growth: minGrowth, max_fee: maxFee })
        .then((r) => r.count)
        .catch(() => null);

  const about = group ? kindPage(group, sub) : null;

  function pageUrlFor(targetPage: number) {
    const qs = new URLSearchParams();
    if (search) qs.set("search", search);
    if (category) qs.set("category", category);
    if (group) qs.set("group", group);
    if (sub) qs.set("sub", sub);
    if (amc) qs.set("amc", amc);
    if (minGrowth) qs.set("growth", String(minGrowth));
    if (maxFee) qs.set("fee", String(maxFee));
    if (sort) qs.set("sort", sort);
    if (targetPage > 1) qs.set("page", String(targetPage));
    const query = qs.toString();
    return query ? `/research?${query}` : "/research";
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <SiteHeader active="research" />

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <h1 className="text-3xl font-bold tracking-tight">Find a fund</h1>

        {discover ? (
          <div className="space-y-4">
            {discoverError && <p className="text-sm text-rose-400">{discoverError}</p>}

            {discovered && (
              <>
                <div className="rounded-lg border border-slate-800 p-4">
                  <h2 className="text-sm font-semibold text-slate-100">{discovered.label}</h2>
                  <p className="text-sm text-slate-400 mt-1">{discovered.criterion}</p>
                  <p className="text-xs text-slate-600 mt-2">
                    Based on {discovered.funds_scanned} funds checked against this filter — a research filter, not a
                    ranking, and not a claim about every fund on the platform.
                  </p>
                </div>

                {discovered.items.length === 0 ? (
                  <p className="text-slate-500 text-sm py-8">
                    None of the funds checked so far matched this filter yet.
                  </p>
                ) : (
                  <div className="rounded-lg border border-slate-800 divide-y divide-slate-800">
                    {discovered.items.map((item) => (
                      <Link
                        key={item.id}
                        href={`/research/${item.id}`}
                        className="flex items-center justify-between px-5 py-4 hover:bg-slate-900 transition-colors"
                      >
                        <div>
                          <div className="font-medium">{item.scheme_name}</div>
                          <div className="text-sm text-slate-500 mt-0.5">
                            {item.amc_name} · {plainLabel(item.category)}
                          </div>
                        </div>
                        <div className="text-sm text-right">
                          <div className="text-slate-500 text-xs">{item.metric_label}</div>
                          <div className="font-mono tabular-nums text-slate-200">{item.metric_value}</div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}

                <Link href="/research" className="inline-block text-sm text-indigo-400 hover:text-indigo-300">
                  ← Browse all funds
                </Link>
              </>
            )}
          </div>
        ) : (
          <>
            <form
              method="get"
              role="search"
              className="flex h-14 items-center gap-2 rounded-full border-2 border-indigo-500 bg-[var(--surface-1)] pl-5 pr-1.5 focus-within:ring-4 focus-within:ring-indigo-500/20"
            >
              <input
                type="search"
                name="search"
                defaultValue={search ?? ""}
                aria-label="Search for a fund by name"
                placeholder="Fund or fund house…"
                className="min-w-0 flex-1 bg-transparent focus:outline-none"
              />
              <button
                type="submit"
                className="h-10 rounded-full bg-indigo-500 px-5 text-sm font-semibold text-[#ffffff] hover:bg-indigo-700"
              >
                Search
              </button>
              {amc && <input type="hidden" name="amc" value={amc} />}
              {group && <input type="hidden" name="group" value={group} />}
              {sub && <input type="hidden" name="sub" value={sub} />}
              {minGrowth && <input type="hidden" name="growth" value={minGrowth} />}
              {maxFee && <input type="hidden" name="fee" value={maxFee} />}
              {sort && <input type="hidden" name="sort" value={sort} />}
            </form>

            <FundFilters
              groups={groups}
              current={{ group, sub, category, sort, growth: minGrowth?.toString(), fee: maxFee?.toString() }}
              searching={Boolean(search)}
            />

            <div className="flex items-baseline justify-between gap-4 text-sm text-slate-400">
              <p aria-live="polite">
                <b className="text-base text-slate-100">{total !== null && `${total.toLocaleString("en-IN")} fund${total === 1 ? "" : "s"}`}</b>
                {amc && ` from fund houses matching “${amc}”`}
                {page > 1 && ` · page ${page}`}
                {funds.length > 0 && (
                  <span className="block">Direct plan. Past growth does not tell you future growth.</span>
                )}
                {about && (
                  <Link href={about} className="text-indigo-500 underline underline-offset-4">
                    About this kind of fund
                  </Link>
                )}
              </p>
              {(search || category || group || amc || minGrowth || maxFee) && (
                <Link href="/research" className="flex-none underline underline-offset-4 hover:text-slate-200">
                  Clear all
                </Link>
              )}
            </div>

            {funds.length === 0 ? (
              <p className="rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-6 text-slate-400">
                {minGrowth || maxFee
                  ? "No fund fits everything you picked. Try a lower growth, a higher cost or another kind of fund."
                  : "No fund found. Try fewer words, such as the fund house name."}
              </p>
            ) : (
              <FundTable funds={funds} />
            )}
          </>
        )}

        {!discover && (page > 1 || hasMore) && (
          <div className="flex items-center justify-between pt-2">
            {page > 1 ? (
              <Link
                href={pageUrlFor(page - 1)}
                className="rounded-md border border-slate-800 px-4 py-2 text-sm text-slate-300 hover:border-slate-700 hover:text-slate-100"
              >
                ← Previous
              </Link>
            ) : (
              <span />
            )}
            {hasMore && (
              <Link
                href={pageUrlFor(page + 1)}
                className="rounded-md border border-slate-800 px-4 py-2 text-sm text-slate-300 hover:border-slate-700 hover:text-slate-100"
              >
                Next →
              </Link>
            )}
          </div>
        )}
        <details open={Boolean(discover)} className="rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-5">
          <summary className="cursor-pointer font-semibold">More ways to search, for detailed research</summary>
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <Link href="/research/amcs" className="text-indigo-500 underline underline-offset-4">
                By fund house
              </Link>
              <Link href="/research/securities" className="text-indigo-500 underline underline-offset-4">
                By a share or bond a fund holds
              </Link>
              <Link href="/research/screener" className="text-indigo-500 underline underline-offset-4">
                Sort by growth, 1 month to 5 years
              </Link>
            </div>
            <ExploreResearchFilters filters={discoveryFilters} activeKey={discover} />
          </div>
        </details>
      </main>
    </div>
  );
}
