import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { notFound } from "next/navigation";

import { FundLoading } from "@/components/fund/FundLoading";
import { FundView } from "@/components/fund/graph/FundView";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { ApiError, getFund, getFundFresh } from "@/lib/api";
import { fundPageMetadata } from "@/lib/fundPageMetadata";
import { readView, type LinkParams } from "@/lib/fundShare";
import type { FundDetail } from "@/types/fund";

/** One lookup shared by the page and its title. A fund marked as not loaded
 * is checked again past the cache, because it may have loaded seconds ago. */
const findFund = cache(async (fundId: number): Promise<FundDetail | null> => {
  if (!Number.isInteger(fundId)) return null;
  try {
    const fund = await getFund(fundId);
    return fund.history_pending ? await getFundFresh(fundId).catch(() => fund) : fund;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
});

export async function generateMetadata({ params }: { params: Promise<{ fundId: string }> }): Promise<Metadata> {
  const fund = await findFund(Number((await params).fundId)).catch(() => null);
  return fund ? fundPageMetadata(fund) : {};
}

export default async function FundDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ fundId: string }>;
  searchParams: Promise<LinkParams>;
}) {
  const fund = await findFund(Number((await params).fundId));
  if (!fund) notFound();

  const query = await searchParams;
  const pending = Boolean(fund.history_pending) && query.prices !== "saved";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <SiteHeader active="research" />
      <Suspense fallback={<FundLoading />}>
        <FundView fund={fund} pending={pending} opening={readView(query)} />
      </Suspense>
    </div>
  );
}
