import type { Metadata } from "next";
import Link from "next/link";
import { Briefcase, GitCompare, PieChart, Target, TrendingUp } from "lucide-react";

import { HomeGame } from "@/components/home/HomeGame";
import { HomeSearch } from "@/components/home/HomeSearch";
import { MarketMonths } from "@/components/home/MarketMonths";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getMarketMonths } from "@/lib/api";
import { HIGHEST_RETURNS } from "@/lib/constants";
import { monthsFromPrices, type StoryMonth } from "@/lib/monthStory";
import { linkPreview } from "@/lib/site";

export const metadata: Metadata = {
  // The layout's "./" turns into "/index" whenever Vercel makes this page
  // again, and search engines would then list the wrong address.
  alternates: { canonical: "/" },
  // Shared scores lead here.
  openGraph: linkPreview("/share-game.png"),
};

/** The market months on this page are made again at most this often. */
export const revalidate = 3600;

/** The home page must never wait for a backend that is asleep. */
const PATIENCE_MS = 8_000;

const QUESTIONS = [
  { href: "/research", title: "How has my fund done?", text: "See it month by month", icon: TrendingUp, tint: "bg-indigo-500 text-[#ffffff]" },
  { href: "/research/compare", title: "How do these two funds differ?", text: "Put them side by side", icon: GitCompare, tint: "bg-violet-600 text-[#ffffff]" },
  { href: "/portfolio", title: "What do I really own?", text: "Upload your statement", icon: Briefcase, tint: "bg-emerald-600 text-[#ffffff]" },
  { href: "/calculators/goal", title: "How much should I save each month?", text: "Work it out from your goal", icon: Target, tint: "bg-amber-500 text-white" },
  { href: "/portfolio/build", title: "How would my funds have done together?", text: "Build a portfolio and test it on past prices", icon: PieChart, tint: "bg-rose-600 text-[#ffffff]" },
];

const kind = (group: string) => `/research?${new URLSearchParams({ group })}`;

const KINDS = [
  { href: "/funds/large-cap", label: "Large companies" },
  { href: "/funds/mid-cap", label: "Medium companies" },
  { href: "/funds/small-cap", label: "Small companies" },
  { href: "/funds/flexi-cap", label: "Any company size" },
  { href: "/funds/elss-tax-saving", label: "Tax saving" },
  { href: "/funds/index-funds", label: "Index funds and ETFs" },
  { href: kind("Hybrid"), label: "Mixed" },
  { href: kind("Debt"), label: "Lending" },
  { href: "/research/amcs", label: "By fund house" },
  { href: HIGHEST_RETURNS.href, label: HIGHEST_RETURNS.name },
  { href: "/research", label: "All funds" },
];

const GUIDES = [
  { href: "/learn", title: "What is a mutual fund?", text: "Start from the basics" },
  { href: "/learn/monthly-saving-sip", title: "What is an SIP?", text: "Investing a fixed amount every month" },
  { href: "/learn/why-look-at-months", title: "Why look at months?", text: "What one yearly number leaves out" },
];

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";
const CARD = `rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-slate-700 hover:shadow-md ${FOCUS}`;
const HEADING = "text-2xl font-bold tracking-tight";

async function marketMonths(): Promise<StoryMonth[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tired = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), PATIENCE_MS);
  });
  const market = await Promise.race([getMarketMonths().catch(() => null), tired]);
  clearTimeout(timer);
  return market?.first_month ? monthsFromPrices(market.first_month, market.prices) : [];
}

export default async function Home() {
  const months = await marketMonths();
  return (
    <div className="min-h-screen bg-[var(--canvas)] bg-hero-wash bg-no-repeat text-white">
      <SiteHeader />

      <main className="mx-auto max-w-5xl space-y-12 px-4 py-8 sm:px-8 sm:py-14 lg:space-y-16">
        <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-12">
          <div>
            <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl sm:leading-tight">
              Is your mutual fund <span className="text-indigo-500">really</span> doing well?
            </h1>
            <p className="mb-5 mt-3 text-lg text-slate-400">See what any fund did, month by month, in plain words.</p>
            <HomeSearch />
            <p className="mt-3 text-slate-400">Free. No login.</p>
          </div>
          <HomeGame months={months} />
        </div>

        <MarketMonths months={months} />

        <section>
          <h2 className={HEADING}>What do you want to know?</h2>
          <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
            {QUESTIONS.map((card) => (
              <Link key={card.href} href={card.href} className={`flex items-center gap-3.5 sm:last:odd:col-span-2 ${CARD}`}>
                <span className={`flex h-11 w-11 flex-none items-center justify-center rounded-xl ${card.tint}`}>
                  <card.icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <span>
                  <span className="block font-semibold">{card.title}</span>
                  <span className="block text-sm text-slate-400">{card.text}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section>
          <h2 className={HEADING}>Find a fund</h2>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {KINDS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={`inline-flex min-h-11 items-center rounded-full border border-slate-800 bg-[var(--surface-1)] px-4 text-sm font-semibold hover:border-slate-700 ${FOCUS}`}
              >
                {label}
              </Link>
            ))}
          </div>
        </section>

        <section>
          <h2 className={HEADING}>New to this?</h2>
          <div className="mt-4 grid gap-3.5 sm:grid-cols-3">
            {GUIDES.map((guide) => (
              <Link key={guide.href} href={guide.href} className={CARD}>
                <span className="block font-semibold">{guide.title}</span>
                <span className="block text-sm text-slate-400">{guide.text}</span>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
