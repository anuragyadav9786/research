import Image from "next/image";
import Link from "next/link";
import { BookOpen, Briefcase, GitCompare, TrendingUp } from "lucide-react";

import { HomeSearch } from "@/components/home/HomeSearch";
import { MarketMonths } from "@/components/home/MarketMonths";
import { HIGHEST_RETURNS } from "@/lib/constants";

const CARDS = [
  { href: "/research", title: "Understand a fund", text: "See it month by month", icon: TrendingUp, tint: "bg-indigo-500 text-[#ffffff]" },
  { href: "/research/compare", title: "Compare funds", text: "Put them side by side", icon: GitCompare, tint: "bg-violet-600 text-[#ffffff]" },
  { href: "/portfolio", title: "Check my portfolio", text: "Upload your statement", icon: Briefcase, tint: "bg-emerald-600 text-[#ffffff]" },
  { href: "/learn", title: "What is a mutual fund?", text: "Start from the basics", icon: BookOpen, tint: "bg-amber-500 text-white" },
];

/** The market months on this page are made again at most this often. */
export const revalidate = 3600;

const LINK_CLASS = "rounded-sm underline underline-offset-4 hover:text-slate-200";

export default function Home() {
  return (
    <div className="min-h-screen bg-[var(--canvas)] bg-hero-wash bg-no-repeat text-white">
      {/* Logo only: the search box and cards below are the navigation here. */}
      <header className="flex items-center gap-2 px-6 py-4">
        <Image src="/icon/icon.png" alt="" width={32} height={32} className="h-8 w-8" priority />
        <span className="text-lg font-semibold tracking-tight">ThinkFin</span>
      </header>

      <main className="mx-auto flex min-h-[70vh] max-w-4xl flex-col items-center justify-center gap-6 px-4 py-12 text-center">
        <span className="rounded-full bg-indigo-900 px-4 py-1.5 text-sm font-semibold text-indigo-500">
          Free mutual fund information
        </span>
        <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
          Is your mutual fund <span className="text-indigo-500">really</span> doing well?
        </h1>
        <p className="text-lg text-slate-400">See what any fund did, month by month, in plain words.</p>

        <HomeSearch />

        <div className="mt-3 grid w-full gap-3.5 sm:grid-cols-2">
          {CARDS.map((card) => (
            <Link
              key={card.href}
              href={card.href}
              className="flex items-center gap-3.5 rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-slate-700 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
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

        <MarketMonths />

        <p className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-slate-500">
          <Link href="/research" className={LINK_CLASS}>
            Browse all funds
          </Link>
          <Link href={HIGHEST_RETURNS.href} className={LINK_CLASS}>
            {HIGHEST_RETURNS.name}
          </Link>
          <Link href="/calculators" className={LINK_CLASS}>
            Saving and goal calculators
          </Link>
        </p>
      </main>
    </div>
  );
}
