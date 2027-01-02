import Link from "next/link";

import { getMarketMonths } from "@/lib/api";
import { formatChange } from "@/lib/fundGraph";
import { changesFromPrices, monthStory } from "@/lib/monthStory";

const YEARS = 5;
/** The home page must never wait for a backend that is asleep. */
const PATIENCE_MS = 8_000;

async function marketChanges(): Promise<number[] | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tired = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), PATIENCE_MS);
  });
  const answer = await Promise.race([getMarketMonths().catch(() => null), tired]);
  clearTimeout(timer);
  const changes = answer ? changesFromPrices(answer.prices, YEARS * 12) : [];
  return changes.length === YEARS * 12 ? changes : null;
}

/** The idea of the whole site in one picture: a single yearly number beside
 * the real months behind it. Left out when the figures cannot be had. */
export async function MarketMonths() {
  const changes = await marketChanges();
  if (!changes) return null;
  const { up, down, total, yearly } = monthStory(changes);
  const biggest = Math.max(...changes.map(Math.abs));

  return (
    <section className="mt-3 w-full rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-5 text-left sm:p-7">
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
      <Link
        href="/learn/guess-the-month"
        className="my-4 inline-flex min-h-12 items-center rounded-full bg-indigo-500 px-6 font-semibold text-[#ffffff] hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
      >
        Can you guess the next month?
      </Link>
      <p className="text-sm text-slate-400">Past returns do not tell you future returns.</p>
    </section>
  );
}
