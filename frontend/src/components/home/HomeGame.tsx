"use client";

import Link from "next/link";
import { useState } from "react";
import { MessageCircle } from "lucide-react";

import { GuessBars } from "@/components/fund/graph/GuessBars";
import { changeColour, formatChange, monthName } from "@/lib/fundGraph";
import { playRound, roundStart, SHORT_ROUND, type Guess, type StoryMonth } from "@/lib/monthStory";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2";
/** Both guesses look alike, so that neither seems to be the right one. */
const GUESS = `min-h-14 rounded-2xl border-2 border-indigo-500 text-lg font-bold hover:bg-indigo-950 ${FOCUS}`;
const CARD = "rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-5 text-left shadow-sm sm:p-6";

/** It speaks of the share market only. AMFI asks distributors to get the fund
 * house's approval before circulating a named fund's performance. */
const shareLink = (score: number) =>
  `https://wa.me/?text=${encodeURIComponent(
    `I guessed ${score} of ${SHORT_ROUND} months of the Indian share market right. Can you do better? ${window.location.origin}`,
  )}`;

/** A short round of the guessing game, ready to play without a start button.
 * The months are picked at the first guess, in the browser, so that this
 * hourly page does not give everyone the same ones. */
export function HomeGame({ months }: { months: StoryMonth[] }) {
  const [first, setFirst] = useState<number | null>(null);
  const [guesses, setGuesses] = useState<Guess[]>([]);

  if (months.length < SHORT_ROUND) {
    return (
      <section className={CARD}>
        <h2 className="text-2xl font-bold tracking-tight">Can you guess the next month?</h2>
        <p className="mt-1 text-slate-400">Live through real months of the Indian share market, one at a time.</p>
        <Link
          href="/learn/guess-the-month"
          className={`mt-4 inline-flex min-h-12 items-center rounded-full bg-indigo-500 px-6 font-semibold text-[#ffffff] hover:bg-indigo-700 ${FOCUS}`}
        >
          Play
        </Link>
      </section>
    );
  }

  const round = first === null ? [] : months.slice(first, first + SHORT_ROUND);
  const { right, score, alwaysUp } = playRound(round.map(({ fund }) => fund), guesses);
  const at = guesses.length;
  const done = at === SHORT_ROUND;
  const last = at > 0 ? round[at - 1].fund : 0;

  function guess(next: Guess) {
    if (first === null) setFirst(roundStart(months.length, Math.random(), SHORT_ROUND));
    setGuesses([...guesses, next]);
  }

  function again() {
    setFirst(null);
    setGuesses([]);
  }

  return (
    <section className={CARD}>
      <h2 className="text-2xl font-bold tracking-tight">
        {done ? `You got ${score} of ${SHORT_ROUND} right` : "Will the next month go up or down?"}
      </h2>
      <GuessBars months={round.slice(0, at)} right={right} count={SHORT_ROUND} />
      <p aria-live="polite" className="mt-1 min-h-12 text-slate-300">
        {done ? (
          <>
            These were {monthName(round[0].key)} to {monthName(round[SHORT_ROUND - 1].key)}. Saying “up” every time would have
            got {alwaysUp}.{" "}
            <Link href="/learn/guess-the-month" className={`rounded-sm text-indigo-500 underline underline-offset-4 ${FOCUS}`}>
              Try 12 months
            </Link>
          </>
        ) : at === 0 ? (
          "Real months of the Indian share market, with the dates hidden. Just guess."
        ) : (
          <>
            <b>{right[at - 1] ? "Right." : "Not this time."}</b> It {last > 0 ? "went up" : last < 0 ? "went down" : "did not move"}{" "}
            <b className={`tabular-nums ${changeColour(last)}`}>({formatChange(last)})</b>.
          </>
        )}
      </p>
      {done ? (
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <a
            href={shareLink(score)}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex min-h-12 items-center gap-2 rounded-full bg-indigo-500 px-5 font-semibold text-[#ffffff] hover:bg-indigo-700 ${FOCUS}`}
          >
            <MessageCircle aria-hidden="true" className="h-5 w-5" />
            Share my score
          </a>
          <button type="button" onClick={again} className={`min-h-12 rounded-full border border-slate-700 px-5 font-semibold hover:border-slate-500 ${FOCUS}`}>
            Play again
          </button>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => guess("up")} className={GUESS}>
            ↑ Up
          </button>
          <button type="button" onClick={() => guess("down")} className={GUESS}>
            ↓ Down
          </button>
        </div>
      )}
      <p className="mt-3 text-sm text-slate-400">Nifty 500 index. Past returns do not tell you future returns.</p>
    </section>
  );
}
