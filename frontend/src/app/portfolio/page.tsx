import { cookies } from "next/headers";

import { ViewSwitch } from "@/components/fund/ViewSwitch";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { PortfolioHome } from "@/components/portfolio/PortfolioHome";
import { asViewMode, VIEW_COOKIE } from "@/lib/viewMode";

export const metadata = {
  title: "Your Investments — ThinkFin",
  description:
    "Upload your mutual fund statement and see how your investments have really done. Free.",
};

export default async function PortfolioPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const view =
    asViewMode((await searchParams).view) ?? asViewMode((await cookies()).get(VIEW_COOKIE)?.value) ?? "simple";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <SiteHeader active="portfolio" />

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold">Check your investments</h1>
            <p className="mt-1 text-slate-400">Upload your statement to see all your mutual funds in one place.</p>
          </div>
          <ViewSwitch path="/portfolio" view={view} />
        </div>

        <PortfolioHome view={view} />

        <p className="text-center text-xs text-slate-500">Research information, not investment advice.</p>
      </main>
    </div>
  );
}
