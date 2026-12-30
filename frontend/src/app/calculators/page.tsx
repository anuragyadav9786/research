import Link from "next/link";
import { CalendarDays, Coins, Target } from "lucide-react";

import { SiteHeader } from "@/components/layout/SiteHeader";
import { CALCULATORS } from "@/lib/calculators";

export const metadata = {
  title: "Saving and goal calculators — ThinkFin",
  description:
    "Free calculators in plain words: how much to save each month for a goal, what a monthly SIP could become, and what a one-time investment could become.",
};

const ICONS = {
  "/calculators/goal": Target,
  "/calculators/monthly-saving": CalendarDays,
  "/calculators/one-time": Coins,
};

export default function CalculatorsPage() {
  return (
    <div className="min-h-screen bg-[var(--canvas)] text-white">
      <SiteHeader active="calculators" />
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-10">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Saving and goal calculators</h1>
          <p className="mt-1 text-slate-400">Pick a question. You can change every number.</p>
        </div>
        <div className="space-y-3.5">
          {CALCULATORS.map((c) => {
            const Icon = ICONS[c.path];
            return (
              <Link
                key={c.path}
                href={c.path}
                className="flex items-center gap-4 rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-slate-700 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-indigo-900 text-indigo-500">
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm text-slate-400">{c.title}</span>
                  <span className="block font-semibold">{c.question}</span>
                  <span className="block text-sm text-slate-400">{c.example}</span>
                </span>
              </Link>
            );
          })}
        </div>
        <p className="text-sm text-slate-400">
          The calculators use a growth rate that you choose. They show what could happen, not what will.
        </p>
      </main>
    </div>
  );
}
