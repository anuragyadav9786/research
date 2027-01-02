"use client";

import Link from "next/link";
import { useState } from "react";

import { changeColour, formatChange, formatMoney, monthName } from "@/lib/fundGraph";
import { afterLastMonth, canGuess, playRound, ROUND, roundStart, STORY_AMOUNT, type Guess, type StoryMonth } from "@/lib/monthStory";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2";
const MAIN = `min-h-12 rounded-full bg-indigo-500 px-6 font-semibold text-[#ffffff] hover:bg-indigo-700 ${FOCUS}`;
/** Both guesses look alike, so that neither seems to be the right one. */
const GUESS = `min-h-16 rounded-2xl border-2 border-indigo-500 px-3 py-2 text-left hover:bg-indigo-950 ${FOCUS}`;
/** A smaller difference than this in rupees is called the same. */
const SAME = 1;

const STEPS = [
  `You start with ${formatMoney(STORY_AMOUNT)}.`,
  "Guess if the next month goes up or down. Up keeps your money in. Down keeps it out.",
  `See what really happened. After ${ROUND} months we show you the dates and your score.`,
];

/** The months met so far as bars, and a "?" for each one still to come. */
function Bars({ months, right }: { months: StoryMonth[]; right: boolean[] }) {
  const biggest = Math.max(0.02, ...months.map(({ fund }) => Math.abs(fund)));
  return (
    <div aria-hidden="true" className="mt-4 flex gap-1">
      {Array.from({ length: ROUND }, (_, i) => {
        const change = months[i]?.fund;
        return (
          <span key={i} className="flex-1 text-center text-sm font-bold">
            <span className="relative block h-24">
              <span className="absolute inset-x-0 top-1/2 h-px bg-slate-700" />
              {change === undefined ? (
                <span className="absolute inset-0 flex items-center justify-center rounded-md bg-[var(--canvas)] text-slate-600">?</span>
              ) : (
                <span
                  className={`absolute inset-x-0 rounded-[3px] ${change < 0 ? "top-1/2 bg-[var(--fall)]" : "bottom-1/2 bg-[var(--gain)]"}`}
                  style={{ height: `${Math.max(2, (Math.abs(change) / biggest) * 50)}%` }}
                />
              )}
            </span>
            <span className="block h-6 text-slate-300">{i < right.length && (right[i] ? "✓" : "✗")}</span>
          </span>
        );
      })}
    </div>
  );
}

/** What the last guess did, in words. */
function Feedback({ guess, change, right, before }: { guess: Guess; change: number; right: boolean; before: number }) {
  const rupees = formatMoney(Math.abs(before * change));
  const went = change > 0 ? "It went up" : change < 0 ? "It went down" : "It did not move";
  const effect =
    change === 0 ? "" : guess === "up" ? `You ${change > 0 ? "gained" : "lost"} ${rupees}.` : change > 0 ? `You missed a gain of ${rupees}.` : `You avoided a loss of ${rupees}.`;
  return (
    <p>
      <b>{right ? "✓ Right." : "✗ Not this time."}</b> You said {guess}. {went}{" "}
      <b className={`tabular-nums ${changeColour(change)}`}>({formatChange(change)})</b>. {effect}
    </p>
  );
}

function Worth({ label, value }: { label: string; value: number }) {
  return (
    <p className="rounded-2xl bg-[var(--canvas)] p-3 sm:px-4">
      <span className="block text-sm text-slate-400">{label}</span>
      <b className="text-2xl tabular-nums">{formatMoney(value)}</b>
    </p>
  );
}

function scoreWords(score: number, alwaysUp: number): string {
  const easy = `Saying “up” every time, without thinking, would have got ${alwaysUp}.`;
  if (score > alwaysUp) return `${easy} You did better this time. Try other months and see if you can do it again.`;
  if (score === alwaysUp) return `${easy} That is the same as you.`;
  return `${easy} That is more than you got.`;
}

function moneyWords(yours: number, stayed: number, left: boolean): string {
  if (!left) return "You kept your money in for every month, the ups and the downs.";
  const gap = yours - stayed;
  if (Math.abs(gap) < SAME) return "Moving your money in and out made no real difference.";
  return gap > 0
    ? `Moving in and out left you with ${formatMoney(gap)} more this time. With other months it could go the other way.`
    : `Moving in and out left you with ${formatMoney(-gap)} less.`;
}

/** Whether the month before was any help, over everything we have. */
function LastMonthClue({ months }: { months: StoryMonth[] }) {
  const after = afterLastMonth(months.map(({ fund }) => fund));
  if (!after) return null;
  return (
    <div>
      <h3 className="font-semibold">Does last month give you a clue?</h3>
      <p className="text-slate-300">
        We checked all {months.length} months we have. After an up month, the next one went up about <b>{after.up} in 10</b>{" "}
        times. After a down month, it went up about <b>{after.down} in 10</b> times.
        {Math.abs(after.up - after.down) <= 1 && " That is nearly the same, so last month told you very little."}
      </p>
    </div>
  );
}

/** Real months met one at a time, without their dates. Guessing each one
 * first shows, better than any warning, that nobody knows what comes next.
 * `what` names the thing in a sentence, as in "this fund". */
export function LiveThroughIt({ months, what }: { months: StoryMonth[]; what: string }) {
  const [first, setFirst] = useState<number | null>(null);
  const [guesses, setGuesses] = useState<Guess[]>([]);
  /** Finished rounds before this one: a lucky round fades in the total. */
  const [earlier, setEarlier] = useState({ rounds: 0, score: 0 });

  const possible = canGuess(months.map(({ fund }) => fund));
  if (possible === "too new") return null;

  const round = first === null ? [] : months.slice(first, first + ROUND);
  const lived = round.slice(0, guesses.length);
  const { yours, stayed, right, score, alwaysUp } = playRound(round.map(({ fund }) => fund), guesses);
  const at = guesses.length;
  const done = at === ROUND;

  function begin() {
    if (done) setEarlier({ rounds: earlier.rounds + 1, score: earlier.score + score });
    setFirst(roundStart(months.length, Math.random()));
    setGuesses([]);
  }

  return (
    <section className="rounded-3xl border border-slate-800 bg-[var(--surface-1)] px-[18px] py-5 sm:p-6">
      <h2 className="text-xl font-semibold">Live through it: can you tell what comes next?</h2>
      {possible === "rarely falls" ? (
        <p className="mt-1 text-slate-400">
          There is little to guess here: {what} went up in {months.filter(({ fund }) => fund > 0).length} of {months.length}{" "}
          months. That does not mean it cannot fall.{" "}
          <Link href="/learn/guess-the-month" className="text-indigo-500 underline underline-offset-4">
            Try it with the share market
          </Link>
        </p>
      ) : first === null ? (
        <>
          <p className="mt-1 text-slate-400">These are real months of {what}. Only the dates are hidden.</p>
          <ol className="mt-4 space-y-3">
            {STEPS.map((step, i) => (
              <li key={step} className="flex gap-3">
                <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-indigo-900 text-sm font-bold text-indigo-300">
                  {i + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
          <button type="button" onClick={begin} className={`${MAIN} mt-5`}>Start</button>
        </>
      ) : (
        <>
          <div aria-live="polite" className={done ? "" : "min-h-36 sm:min-h-28"}>
            {done ? (
              <>
                <p className="mt-2 text-3xl font-bold tracking-tight">You got {score} of {ROUND} right</p>
                <p className="mt-1">{scoreWords(score, alwaysUp)}</p>
                {earlier.rounds > 0 && (
                  <p className="mt-1 font-semibold">
                    All {earlier.rounds + 1} tries together: {earlier.score + score} of {(earlier.rounds + 1) * ROUND} right.
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="mt-2 text-sm text-slate-400">Your money</p>
                <p className="text-4xl font-bold tabular-nums tracking-tight">{formatMoney(yours[at])}</p>
                <div className="mt-1">
                  {at === 0 ? (
                    <p>You have not seen any month yet. Just guess.</p>
                  ) : (
                    <Feedback guess={guesses[at - 1]} change={lived[at - 1].fund} right={right[at - 1]} before={yours[at - 1]} />
                  )}
                </div>
              </>
            )}
          </div>

          <Bars months={lived} right={right} />

          {done ? (
            <div className="space-y-4">
              <p className="flex justify-between text-sm text-slate-400">
                <span>{monthName(round[0].key)}</span>
                <span>{monthName(round[ROUND - 1].key)}</span>
              </p>
              <div>
                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  <Worth label="Your guesses" value={yours[ROUND]} />
                  <Worth label="Staying in all along" value={stayed[ROUND]} />
                </div>
                <p className="mt-2">{moneyWords(yours[ROUND], stayed[ROUND], guesses.includes("down"))}</p>
              </div>
              <LastMonthClue months={months} />
              <p className="rounded-2xl bg-indigo-950 p-4 text-lg font-semibold">
                Nobody knows what next month will bring. What you can decide is how big a fall you could live with.
              </p>
              <button type="button" onClick={begin} className={MAIN}>
                {months.length > ROUND ? "Try other months" : "Try again"}
              </button>
              <p className="text-sm text-slate-400">
                Money kept out earns nothing here. Tax and exit charges are not counted. Past returns do not tell you future
                returns.
              </p>
            </div>
          ) : (
            <div role="group" aria-labelledby="next-month" className="mt-2">
              <p id="next-month" className="text-lg font-semibold">
                Month {at + 1} of {ROUND}: will it go up or down?
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                <button type="button" onClick={() => setGuesses([...guesses, "up"])} className={GUESS}>
                  <b className="block text-lg">↑ Up</b>
                  <span className="text-sm text-slate-400">Money in</span>
                </button>
                <button type="button" onClick={() => setGuesses([...guesses, "down"])} className={GUESS}>
                  <b className="block text-lg">↓ Down</b>
                  <span className="text-sm text-slate-400">Money out</span>
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
