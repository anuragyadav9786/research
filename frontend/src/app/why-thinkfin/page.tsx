import Link from "next/link";

import { SiteHeader } from "@/components/layout/SiteHeader";

export const metadata = {
  title: "Why ThinkFin — ThinkFin",
  description: "ThinkFin shows what a mutual fund did month by month, in plain words, instead of one yearly number.",
};

const QUESTIONS = [
  { title: "How often did it go up?", text: "We count the months that went up and the months that went down." },
  { title: "How bad did it get?", text: "We name the worst month, and show what an average down month did to ₹10,000." },
  { title: "Could I have sat through it?", text: "“Live through it” asks you to guess each month before you see it. You soon find out how hard that is." },
  { title: "Did it do better than the market?", text: "Where we have the figures, we set each month beside the same month of the fund’s benchmark." },
];

const NEVER = [
  "We do not tell you to buy, keep or sell a fund.",
  "We do not give funds stars, scores or a “best fund” label.",
  "We do not say that the past will repeat.",
];

const CARD = "rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-6";

export default function WhyThinkFinPage() {
  return (
    <div className="min-h-screen bg-[var(--canvas)] text-white">
      <SiteHeader />
      <main className="mx-auto max-w-2xl space-y-5 px-4 py-10">
        <h1 className="text-3xl font-bold tracking-tight">Why ThinkFin?</h1>
        <p className="text-lg text-slate-300">
          Most places ask, “How much did the fund return?” We also ask, “What was it like to own it?”
        </p>
        <section className={CARD}>
          <h2 className="text-lg font-semibold">We show the months</h2>
          <p className="mt-1 text-slate-300">
            “12% a year” sounds smooth. Real money goes up in some months and down in others. If you only see the yearly
            number, the first bad month comes as a shock.{" "}
            <Link href="/learn/why-look-at-months" className="text-indigo-500 underline underline-offset-4">
              Read why months matter
            </Link>
          </p>
        </section>
        <section className={CARD}>
          <h2 className="text-lg font-semibold">Four questions we help you answer</h2>
          <dl className="mt-3 space-y-4">
            {QUESTIONS.map(({ title, text }) => (
              <div key={title}>
                <dt className="font-semibold">{title}</dt>
                <dd className="text-slate-300">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className={CARD}>
          <h2 className="text-lg font-semibold">What we never do</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-slate-300">
            {NEVER.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/research" className="rounded-full bg-indigo-500 px-6 py-3 font-semibold text-[#ffffff] hover:bg-indigo-700">
            Look up a fund
          </Link>
          <Link href="/methodology" className="text-indigo-500 underline underline-offset-4">
            How we work out every figure
          </Link>
        </div>
        <p className="text-sm text-slate-400">ThinkFin shows information, not investment advice.</p>
      </main>
    </div>
  );
}
