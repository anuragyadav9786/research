import Link from "next/link";

import { formatChange } from "@/lib/fundGraph";
import { monthStory, type StoryMonth } from "@/lib/monthStory";

const YEARS = 5;

/** The idea of the whole site in one picture: a single yearly number beside
 * the real months behind it. Left out when there are too few months. */
export function MarketMonths({ months }: { months: StoryMonth[] }) {
  const changes = months.slice(-YEARS * 12).map(({ fund }) => fund);
  if (changes.length < YEARS * 12) return null;
  const { up, down, total, yearly } = monthStory(changes);
  const biggest = Math.max(...changes.map(Math.abs));

  return (
    <section className="rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-5 text-left sm:p-7">
      <h2 className="text-2xl font-bold tracking-tight">One number hides the story</h2>
      <div className="mt-4 grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-8">
        <div>
          <p className="text-sm text-slate-400">What most places show</p>
          <p className="text-3xl font-bold tabular-nums">{formatChange(yearly!)}</p>
          <p className="text-sm text-slate-400">a year, for {YEARS} years</p>
        </div>
        <div>
          <p className="text-sm text-slate-400">What those {YEARS} years were really like</p>
          <div
            role="img"
            aria-label={`${total} monthly bars: ${up} months went up and ${down} went down.`}
            className="relative mt-2 flex h-24 gap-px sm:gap-[3px]"
          >
            <span className="absolute inset-x-0 top-1/2 h-px bg-slate-700" />
            {changes.map((change, i) => (
              <span key={i} className="relative flex-1">
                <span
                  className={`absolute inset-x-0 rounded-[2px] ${change < 0 ? "top-1/2 bg-[var(--fall)]" : "bottom-1/2 bg-[var(--gain)]"}`}
                  style={{ height: `${Math.max(2, (Math.abs(change) / biggest) * 50)}%` }}
                />
              </span>
            ))}
          </div>
          <p className="mt-2">
            <b className="text-emerald-400">{up} months up</b>, <b className="text-rose-400">{down} months down</b>
          </p>
        </div>
      </div>
      <p className="mt-4 text-sm text-slate-400">
        This is the Nifty 500, a list of 500 of the biggest companies on India’s share market. We show every fund this way.{" "}
        <Link href="/learn/why-look-at-months" className="rounded-sm font-semibold text-indigo-500 underline underline-offset-4">
          Why months matter
        </Link>
      </p>
      <p className="mt-2 text-sm text-slate-400">Past returns do not tell you future returns.</p>
    </section>
  );
}
