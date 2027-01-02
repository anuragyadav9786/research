import { cookies } from "next/headers";

import { SiteHeader } from "@/components/layout/SiteHeader";
import { FundMix } from "@/components/mix/FundMix";
import { readSettings } from "@/lib/fundMix";
import { asViewMode, VIEW_COOKIE } from "@/lib/viewMode";

export const metadata = {
  title: "Build a mutual fund portfolio and see its past growth — ThinkFin",
  description:
    "Pick up to five mutual funds, set a share for each, and see how they would have done together. Check overlap, falls and cost. Free, no login.",
};

export default async function FundMixPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const added = typeof params.add === "string" ? Number(params.add) : 0;
  const asked = typeof params.view === "string" ? params.view : undefined;
  const view = asViewMode(asked) ?? asViewMode((await cookies()).get(VIEW_COOKIE)?.value) ?? "simple";

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-slate-100">
      <SiteHeader active="portfolio" />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
        <FundMix view={view} initial={readSettings(params)} adding={Number.isInteger(added) && added > 0 ? added : null} />
      </main>
    </div>
  );
}
