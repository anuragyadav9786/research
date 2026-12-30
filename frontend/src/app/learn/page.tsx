import Link from "next/link";

import { GuideLinks } from "@/components/learn/GuideLinks";
import { SiteHeader } from "@/components/layout/SiteHeader";

export const metadata = {
  title: "What is a mutual fund? — ThinkFin",
  description:
    "A short, plain introduction to mutual funds for people who have never invested in one.",
};

const SECTIONS = [
  {
    title: "Money pooled together",
    text: "A mutual fund collects money from many people and invests it as one pool. A fund company runs it, and a fund manager decides what to buy. Mutual funds in India are regulated by SEBI.",
  },
  {
    title: "What you own",
    text: "You get units of the fund. The price of one unit is called the NAV. It changes on business days as the investments rise and fall.",
  },
  {
    title: "Two ways to put money in",
    text: "You can invest once, or a fixed amount every month. The monthly way is called an SIP.",
  },
  {
    title: "Main kinds of fund",
    text: "Share funds buy parts of companies and can rise and fall sharply. Lending funds lend to governments and companies; they usually move less, but can still lose money. Mixed funds do some of both. Index funds copy a market index.",
  },
  {
    title: "Before you invest",
    text: "Returns are not guaranteed and you can get back less than you put in. Every fund charges a yearly fee. Some charge extra if you take money out early, some lock it in for a period, and gains can be taxed.",
  },
];

export default function LearnPage() {
  return (
    <div className="min-h-screen bg-[var(--canvas)] text-white">
      <SiteHeader />
      <main className="mx-auto max-w-2xl space-y-5 px-4 py-10">
        <h1 className="text-3xl font-bold tracking-tight">What is a mutual fund?</h1>
        {SECTIONS.map((section) => (
          <section key={section.title} className="rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-6">
            <h2 className="text-lg font-semibold">{section.title}</h2>
            <p className="mt-1 text-slate-300">{section.text}</p>
          </section>
        ))}
        <div className="flex justify-center pt-2">
          <Link href="/" className="rounded-full bg-indigo-500 px-6 py-3 font-semibold text-[#ffffff] hover:bg-indigo-700">
            Search for a fund
          </Link>
        </div>
        <GuideLinks title="Read next" />
        <p className="text-center text-xs text-slate-500">General information, not investment advice.</p>
      </main>
    </div>
  );
}
