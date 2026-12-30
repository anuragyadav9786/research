import { cookies } from "next/headers";

import { SiteHeader } from "@/components/layout/SiteHeader";
import { FundMix } from "@/components/mix/FundMix";
import { readSettings } from "@/lib/fundMix";
import { asViewMode, VIEW_COOKIE } from "@/lib/viewMode";

// Open to people with the link only for now: not in the menu or the sitemap,
// and search engines are told to leave it out.
export const metadata = {
  title: "Test a mix of funds — ThinkFin",
  description: "Pick up to five mutual funds and see how they would have done together.",
  robots: { index: false, follow: false },
};

export default async function FundMixPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const asked = typeof params.view === "string" ? params.view : undefined;
  const view = asViewMode(asked) ?? asViewMode((await cookies()).get(VIEW_COOKIE)?.value) ?? "simple";

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-slate-100">
      <SiteHeader active="portfolio" />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
        <FundMix view={view} initial={readSettings(params)} />
      </main>
    </div>
  );
}
