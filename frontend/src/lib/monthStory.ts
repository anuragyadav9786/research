import type { FundMonth } from "./fundGraph";

/** The sums behind the plain-words parts of a fund page. Only types are
 * imported, so that `npm test` can run this file as it is. */

/** The round amount every example on these parts uses. */
export const STORY_AMOUNT = 10_000;

const average = (values: number[]) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null);

/** Months as people can picture them: how many of every ten went up, and what
 * an average up month and an average down month did. */
export function monthStory(changes: number[]) {
  const ups = changes.filter((change) => change > 0);
  const downs = changes.filter((change) => change < 0);
  const total = changes.length;
  return {
    total,
    up: ups.length,
    down: downs.length,
    upOfTen: total >= 10 ? outOfTen(ups.length, total) : null,
    averageUp: average(ups),
    averageDown: average(downs),
    /** The single yearly figure other places show. Under a year it misleads. */
    yearly: total >= 12 ? changes.reduce((worth, change) => worth * (1 + change), 1) ** (12 / total) - 1 : null,
  };
}

/** Never rounds to "all" or "none" unless that is exactly true. */
function outOfTen(part: number, total: number): number {
  if (part === 0 || part === total) return part === 0 ? 0 : 10;
  return Math.min(9, Math.max(1, Math.round((part / total) * 10)));
}

/* ---- Living through the months one at a time ---- */

/** Short enough to finish, and to try again with other months. */
export const ROUND = 12;
/** On the home page, where people have not yet decided to stay. */
export const SHORT_ROUND = 6;
/** With fewer falls than this there is nothing to guess: saying "up" is
 * nearly always right, as in a fund that lends for a few days. */
const FEWEST_FALLS = 0.1;

export function canGuess(changes: number[]): "yes" | "too new" | "rarely falls" {
  if (changes.length < ROUND) return "too new";
  return changes.filter((change) => change < 0).length / changes.length < FEWEST_FALLS ? "rarely falls" : "yes";
}

/** A random place to start, so that nobody is shown a hand-picked stretch.
 * `random` is from 0 up to 1. */
export const roundStart = (total: number, random: number, length = ROUND) =>
  Math.min(total - length, Math.floor(random * (total - length + 1)));

export type Guess = "up" | "down";

const isRight = (change: number, guess: Guess) => (guess === "up" ? change > 0 : change < 0);

/** The round so far. A guess of "up" keeps the money in for that month and
 * "down" keeps it out, where it stays as it is. */
export function playRound(changes: number[], guesses: Guess[], start = STORY_AMOUNT) {
  const yours = [start];
  const stayed = [start];
  guesses.forEach((guess, i) => {
    yours.push(yours[i] * (guess === "up" ? 1 + changes[i] : 1));
    stayed.push(stayed[i] * (1 + changes[i]));
  });
  const right = guesses.map((guess, i) => isRight(changes[i], guess));
  return {
    yours,
    stayed,
    right,
    score: right.filter(Boolean).length,
    /** The score of someone who says "up" every time. */
    alwaysUp: guesses.filter((_, i) => isRight(changes[i], "up")).length,
  };
}

/** Too few of either kind of month would make the answer chance. */
const ENOUGH = 10;

/** Of every ten months after an up month, and after a down month, how many
 * went up. Null without enough of both. */
export function afterLastMonth(changes: number[]): { up: number; down: number } | null {
  const next = (kind: (change: number) => boolean) => changes.slice(1).filter((_, i) => kind(changes[i]));
  const [afterUp, afterDown] = [next((c) => c > 0), next((c) => c < 0)];
  if (afterUp.length < ENOUGH || afterDown.length < ENOUGH) return null;
  const share = (months: number[]) => outOfTen(months.filter((c) => c > 0).length, months.length);
  return { up: share(afterUp), down: share(afterDown) };
}

/* ---- The market's months, for the home page ---- */

/** Changes between the first prices of neighbouring months, newest `count`. */
export function changesFromPrices(prices: number[], count: number): number[] {
  return prices.slice(1).map((price, i) => price / prices[i] - 1).slice(-count);
}

export type StoryMonth = Pick<FundMonth, "key" | "fund">;

/** An index's prices as months. Each price is the first of its month, so a
 * month's change runs to the first price of the month after it. */
export function monthsFromPrices(firstMonth: string, prices: number[]): StoryMonth[] {
  const [year, month] = firstMonth.split("-").map(Number);
  return changesFromPrices(prices, prices.length).map((fund, i) => ({ key: year * 12 + month - 1 + i, fund }));
}
