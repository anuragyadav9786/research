"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Disclosure } from "@/components/fund/Disclosure";
import { MixGraph } from "./MixGraph";
import { formatLakh, formatRupees, formatSpokenRupees } from "@/lib/format";
import {
  everyStart,
  fourChecks,
  LIMITS,
  lookInside,
  monthName,
  pieces,
  putIn,
  ride,
  run,
  spreadOfRuns,
  YEARLY_RISE,
  type HeldPart,
  type Month,
  type Part,
  type Plan,
  type Series,
  type Verdict,
} from "@/lib/fundMix";

export interface ReadyMix {
  mix: (Part & HeldPart)[];
  index: Series | null;
  /** The index at the end of each month; `index` is at the start of it. */
  indexEnds: Series | null;
  from: Month;
  end: Month;
  newest: string;
  plan: Plan;
  years: number;
  /** The years asked for, when the mix is too new for them. */
  shortFor: number | null;
}

export const CARD = "rounded-[28px] border border-slate-800 bg-[var(--surface-1)] p-5 sm:p-6";

const amountText = (value: number) => (value < 1e5 ? formatRupees(value) : formatSpokenRupees(value));
/** Results keep both decimals, so the figure does not change width while a slider moves. */
export function money(value: number): string {
  if (value < 1e5) return formatRupees(value);
  return value < 9.995e6 ? formatLakh(value) : `₹${(value / 1e7).toFixed(2)} crore`;
}
export const percent = (value: number) => `${value < -0.05 ? "−" : ""}${Math.abs(value).toFixed(1)}%`;
export const yearsText = (years: number) => (years === 1 ? "1 year" : `${years} years`);

const TAGS: Record<Verdict, [string, string]> = {
  good: ["✓ Within the limit", "bg-emerald-900 text-emerald-200"],
  closer: ["! Past the limit", "bg-amber-900 text-amber-100"],
  partly: ["Not fully checked", "bg-slate-900 text-slate-300"],
  unchecked: ["Not checked", "bg-slate-900 text-slate-300"],
};

function Tag({ verdict }: { verdict: Verdict }) {
  const [text, colours] = TAGS[verdict];
  return <span className={`whitespace-nowrap rounded-xl px-2.5 py-1 text-sm font-semibold ${colours}`}>{text}</span>;
}

/** What each fund put in and became. */
function EachFund({ mix: { mix, plan, end, years } }: { mix: ReadyMix }) {
  const months = years * 12;
  const each = pieces(mix, plan, end - months, months);
  return (
    <section className={CARD}>
      <h2 className="text-lg font-bold">What each fund added</h2>
      <table className="mt-2 w-full text-right tabular-nums">
        <thead className="text-sm text-slate-400">
          <tr>
            <th scope="col" className="py-2 text-left font-medium">
              Fund
            </th>
            <th scope="col" className="pl-3 font-medium">
              Put in
            </th>
            <th scope="col" className="pl-3 font-medium">
              Now
            </th>
          </tr>
        </thead>
        <tbody>
          {mix.map(({ fund, share }, i) => (
            <tr key={fund.id} className="border-t border-slate-800 align-top">
              <th scope="row" className="py-3 text-left font-normal">
                {fund.name}
                <span className="block text-sm text-slate-400">
                  {Math.round(share)}% of what you put in, {Math.round(each[i].nowPct)}% now
                </span>
              </th>
              <td className="whitespace-nowrap py-3 pl-3">{money(each[i].putIn)}</td>
              <td className="whitespace-nowrap py-3 pl-3 font-bold">{money(each[i].value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** The bright card, when there is no result yet. */
export function ResultNote({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return (
    <section
      aria-live="polite"
      aria-busy={busy || undefined}
      className={`rounded-[28px] bg-panel-wash p-6 text-lg font-semibold text-[#ffffff] sm:p-8 ${busy ? "animate-pulse" : ""}`}
    >
      {children}
    </section>
  );
}

/** Keeps the result in sight on a phone while the funds are being changed. */
function ResultBar({ value, yearly, card }: { value: string; yearly: string; card: React.RefObject<HTMLElement | null> }) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!card.current) return;
    const watcher = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting), { threshold: 0.3 });
    watcher.observe(card.current);
    return () => watcher.disconnect();
  }, [card]);
  if (!away) return null;
  return (
    <button
      type="button"
      onClick={() => card.current?.scrollIntoView({ behavior: "smooth", block: "center" })}
      className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between bg-panel px-5 py-3 text-left text-[#ffffff] lg:hidden"
    >
      <span className="text-sm">
        Would now be
        <b className="block text-xl">{value}</b>
      </span>
      <span className="text-sm">{yearly} a year</span>
    </button>
  );
}

/** What the money would be worth now: the first thing on the page. */
export function MixHero({ mix: ready }: { mix: ReadyMix }) {
  const { mix, index, end, plan, years, shortFor, newest } = ready;
  const card = useRef<HTMLElement>(null);
  const months = years * 12;
  const span = yearsText(years);
  const now = run(mix, plan, end - months, months);
  const market = index && run([{ series: index, share: 100 }], plan, end - months, months);
  const invested =
    plan.way === "once"
      ? `${amountText(plan.amount)} invested ${span} ago`
      : `${formatRupees(plan.amount)} a month${plan.way === "rising" ? `, rising ${YEARLY_RISE * 100}% a year,` : ""} for the last ${span}`;

  return (
    <>
      <section ref={card} aria-live="polite" className="rounded-[28px] bg-panel-wash p-6 text-[#ffffff] sm:p-8">
        <h2 className="text-lg font-medium">{invested} would now be</h2>
        <p className="mt-1 text-5xl font-bold tracking-tight tabular-nums sm:text-6xl">{money(now.value)}</p>
        <p className="mt-2">
          {percent(now.yearly)} a year{plan.way !== "once" && `. You put in ${amountText(putIn(plan, months))}`}
        </p>
        {shortFor && (
          <p className="mt-4 rounded-xl bg-[#ffffff]/15 px-4 py-2.5 text-sm">
            {newest} is too new for {yearsText(shortFor)}, so this shows {span}.
          </p>
        )}
        {market && (
          <p className="mt-4 border-t border-[#ffffff]/25 pt-4">In the Nifty 500, it would be {money(market.value)}.</p>
        )}
      </section>
      <ResultBar value={money(now.value)} yearly={percent(now.yearly)} card={card} />
    </>
  );
}

/** The graph, each fund's part, other times to start, and the four checks. */
export function MixResult({ mix: ready }: { mix: ReadyMix }) {
  const { mix, index, from, end, plan, years, newest } = ready;
  const months = years * 12;
  const span = yearsText(years);
  const { best, usual, worst, starts } = useMemo(() => {
    const runs = everyStart(mix, plan, from, end, months);
    return { ...spreadOfRuns(runs), starts: runs.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- plan is rebuilt on every render
  }, [mix, plan.way, plan.amount, from, end, months]);
  const checks = useMemo(
    () => fourChecks(mix, lookInside(mix), ride(mix, from, end), index && ride([{ series: index, share: 100 }], from, end), from),
    [mix, index, from, end],
  );

  return (
    <>
      <MixGraph mix={ready} />
      {mix.length > 1 && <EachFund mix={ready} />}
      <section className={CARD}>
        <h2 className="text-lg font-bold">What if you had started at another time?</h2>
        <p className="text-sm text-slate-400">Returns over {span}, depending on when you started</p>
        <dl className="mb-3 mt-1">
          {(
            [
              ["Best time", best],
              ["Usual", usual],
              ["Worst time", worst],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-3 border-b border-slate-800 py-3">
              <dt>{label}</dt>
              <dd className="text-lg font-bold tabular-nums">{percent(value)} a year</dd>
            </div>
          ))}
        </dl>
        <Disclosure label="How we work this out" expandedLabel="How we work this out">
          <p className="text-sm text-slate-400">
            We tried {starts} start months, from {monthName(from)} to {monthName(end - months)}. “Usual” is the middle
            one: half did better and half did worse. This is called the rolling return.
            {from > 0 && ` We cannot start earlier because ${newest} has no prices we can use before ${monthName(from)}.`}
          </p>
        </Disclosure>
      </section>

      <section className={CARD}>
        <h2 className="text-lg font-bold">Four things to check</h2>
        {checks.map((check) => (
          <div key={check.question} className="border-b border-slate-800 py-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-semibold">{check.question}</h3>
              <Tag verdict={check.verdict} />
            </div>
            <p className="mt-0.5 text-xl font-bold">{check.answer}</p>
            <p className="text-sm text-slate-400">{check.detail}</p>
          </div>
        ))}
        <div className="mt-4">
          <Disclosure label="What the colours mean" expandedLabel="What the colours mean">
            <div className="space-y-2 text-sm text-slate-300">
              <p>
                <Tag verdict="good" /> The figure is inside the limit we set for that check.
              </p>
              <p>
                <Tag verdict="closer" /> The figure is past it. That is a reason to understand it, not to buy or sell.
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  <b>Overlap:</b> two funds share {LIMITS.overlapPct}% or more of what they hold.
                </li>
                <li>
                  <b>Spread:</b> over {LIMITS.topFivePct}% is in five companies, or over {LIMITS.industryPct}% is in one
                  industry. About three in four share funds stay below each of these.
                </li>
                <li>
                  <b>Fall:</b> it fell over {LIMITS.extraFallPct} points further than the Nifty 500.
                </li>
                <li>
                  <b>Cost:</b> over {LIMITS.feePct}% a year. About three in four share funds cost less.
                </li>
              </ul>
              <p>Grey means we do not have enough information to say.</p>
            </div>
          </Disclosure>
        </div>
      </section>
    </>
  );
}
