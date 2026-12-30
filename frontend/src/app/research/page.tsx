import Link from "next/link";

import { SiteHeader } from "@/components/layout/SiteHeader";
import { FigureFilters } from "@/components/fund/FigureFilters";
import { FundFigures } from "@/components/fund/FundFigures";
import { ExploreResearchFilters } from "@/components/fund/ExploreResearchFilters";
import { ApiError, countFunds, getCategories, getDiscoveredFunds, getDiscoveryFilters, listFunds } from "@/lib/api";
import { PERSONAS } from "@/lib/constants";
import { MAX_FEES, MIN_GROWTHS, pickFigure } from "@/lib/fundFilters";
import { categoryChip, categoryTint, plainCategory, plainGroup } from "@/lib/plainCategory";

export const metadata = {
  title: "Find a fund — ThinkFin",
  description:
    "Search every Direct Growth mutual fund in India by name, fund house or kind, and see how it has done in plain words.",
};

const PAGE_SIZE = 50;

const SORTS = [
  ["growth", "Growth"],
  ["fee", "Lowest fee"],
] as const;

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
    persona?: string;
    discover?: string;
    sort?: string;
    growth?: string;
    fee?: string;
  }>;
}) {
  const { search, category, group, sub, amc, page: pageParam, persona: personaId, discover, sort: sortParam, growth, fee } = await searchParams;
  const minGrowth = pickFigure(MIN_GROWTHS, growth);
  const maxFee = pickFigure(MAX_FEES, fee);
  const page = Math.max(1, Number(pageParam) || 1);

  const sort = SORTS.find(([key]) => key === sortParam)?.[0];

  const { filters: discoveryFilters } = await getDiscoveryFilters().catch(() => ({ filters: [] }));

  const { groups } = await getCategories().catch(() => ({ groups: [] }));
  const activeGroup = groups.find((g) => g.group === group);

  function categoryUrl(nextGroup?: string, nextSub?: string) {
    const qs = new URLSearchParams();
    if (search) qs.set("search", search);
    if (amc) qs.set("amc", amc);
    if (nextGroup) qs.set("group", nextGroup);
    if (nextSub) qs.set("sub", nextSub);
    if (sort) qs.set("sort", sort);
    if (minGrowth) qs.set("growth", String(minGrowth));
    if (maxFee) qs.set("fee", String(maxFee));
    const query = qs.toString();
    return query ? `/research?${query}` : "/research";
  }

  function chipClass(active: boolean) {
    return `inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
      active
        ? "border-indigo-500 bg-indigo-500 font-semibold text-[#ffffff]"
        : "border-slate-800 bg-[var(--surface-1)] text-slate-300 hover:border-slate-700"
    }`;
  }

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

  // Only trusted when it actually matches the category this persona
  // defines — a stray/stale ?persona= param on an otherwise different
  // filter shouldn't label results with the wrong persona's copy.
  const persona = PERSONAS.find((p) => p.id === personaId && p.categories?.join(",") === category);

  function pageUrlFor(targetPage: number, targetSort: string | undefined = sort) {
    const qs = new URLSearchParams();
    if (search) qs.set("search", search);
    if (category) qs.set("category", category);
    if (group) qs.set("group", group);
    if (sub) qs.set("sub", sub);
    if (amc) qs.set("amc", amc);
    if (persona) qs.set("persona", persona.id);
    if (minGrowth) qs.set("growth", String(minGrowth));
    if (maxFee) qs.set("fee", String(maxFee));
    if (targetSort) qs.set("sort", targetSort);
    if (targetPage > 1) qs.set("page", String(targetPage));
    const query = qs.toString();
    return query ? `/research?${query}` : "/research";
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <SiteHeader active="research" />

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Find a fund</h1>
          <p className="mt-1 text-slate-400">Search by name, or narrow the list by kind, past growth and yearly fee.</p>
          {!discover && persona && (
            <p className="text-indigo-500 text-sm mt-1">
              {persona.label}: {persona.description}
            </p>
          )}
        </div>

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

            <FigureFilters minGrowth={minGrowth} maxFee={maxFee} />

            {groups.length > 0 && (
              <nav aria-label="Kinds of fund" className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Link href={categoryUrl()} className={chipClass(!group && !category)}>
                    All kinds
                  </Link>
                  {groups.map((g) => (
                    <Link key={g.group} href={categoryUrl(g.group)} className={chipClass(g.group === group)}>
                      {plainGroup(g.group)}
                    </Link>
                  ))}
                </div>
                {activeGroup && (
                  <div className="flex flex-wrap gap-2 rounded-2xl bg-slate-900 p-3">
                    {activeGroup.sub_categories.map((c) => (
                      <Link
                        key={c.name}
                        href={categoryUrl(activeGroup.group, c.name === sub ? undefined : c.name)}
                        className={chipClass(c.name === sub)}
                      >
                        {categoryChip(activeGroup.group, c.name)}
                      </Link>
                    ))}
                  </div>
                )}
              </nav>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-400">
              <p aria-live="polite">
                {total !== null && `${total.toLocaleString("en-IN")} fund${total === 1 ? "" : "s"}`}
                {amc && ` from fund houses matching “${amc}”`}
                {page > 1 && ` · page ${page}`}
              </p>
              {(search || category || group || amc || minGrowth || maxFee) && (
                <Link href="/research" className="underline underline-offset-4 hover:text-slate-200">
                  Clear all
                </Link>
              )}
            </div>

            {funds.length > 0 && (
              <div className="space-y-2">
                <nav aria-label="Sort funds" className="flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-sm text-slate-400">Sort by</span>
                  {/* "" rather than undefined, which would keep the current sort. */}
                  {[["", search ? "Best match" : "Name"] as const, ...SORTS].map(([key, label]) => (
                    <Link
                      key={key}
                      href={pageUrlFor(1, key)}
                      aria-current={key === (sort ?? "") ? "true" : undefined}
                      className={chipClass(key === (sort ?? ""))}
                    >
                      {label}
                    </Link>
                  ))}
                </nav>
                <p className="text-sm text-slate-500">
                  Figures are for the Direct plan. Past growth does not tell you future growth.
                </p>
              </div>
            )}

            {funds.length === 0 ? (
              <p className="rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-6 text-slate-400">
                {minGrowth || maxFee
                  ? "No fund fits everything you picked. Try a lower growth, a higher fee or another kind of fund."
                  : "No fund found. Try fewer words, such as the fund house name."}
              </p>
            ) : (
              <ul className="space-y-2">
                {funds.map((fund) => (
                  <li key={fund.id}>
                    <Link
                      href={`/research/${fund.id}`}
                      className="block rounded-2xl border border-slate-800 bg-[var(--surface-1)] px-5 py-4 transition-colors hover:border-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <span className="block font-semibold">{fund.scheme_name}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${categoryTint(fund.category)}`}>
                          {plainLabel(fund.category)}
                        </span>
                        {fund.amc_name}
                      </span>
                      <FundFigures growth={fund.growth_3y_pct} fee={fund.fee_pct} />
                    </Link>
                  </li>
                ))}
              </ul>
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
