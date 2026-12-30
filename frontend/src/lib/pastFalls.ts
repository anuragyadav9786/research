import type { CASPastFall } from "@/types/cas";

/** Rounds to a size that suits the amount held: a replay of old prices is a
 * rough guide, so "₹1,70,000" is more honest than "₹1,69,803". */
export function roundingStep(amount: number): number {
  const held = Math.round(amount); // ₹99,999.96 is ₹1,00,000 to a reader
  if (held >= 1e7) return 1e5;
  if (held >= 1e6) return 1e4;
  if (held >= 1e5) return 1000;
  if (held >= 1e4) return 100;
  return held >= 1000 ? 10 : 1;
}

export const roundTo = (value: number, step: number) => Math.round(value / step) * step;

/** "2020", or "2021 to 2022" when the fall ran into another year. */
export function fallYears(fall: CASPastFall): string {
  const [from, to] = [fall.market_start_date, fall.market_end_date].map((d) => d.slice(0, 4));
  return from === to ? from : `${from} to ${to}`;
}

/** "3 weeks", "7½ months", "1 year 2 months". */
export function spokenGap(from: string, to: string): string {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
  const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (days < 14) return count(days, "day");
  if (days < 56) return count(Math.round(days / 7), "week");
  const halves = Math.round((days / 30.44) * 2);
  if (halves < 24) return `${Math.floor(halves / 2)}${halves % 2 ? "½" : ""} months`;
  const months = Math.round(days / 30.44);
  const rest = months % 12;
  return count(Math.floor(months / 12), "year") + (rest ? ` ${count(rest, "month")}` : "");
}

/** The fall to open on: the hardest one that covers at least half the money,
 * else the one that covers the most of it. */
export function firstToShow(falls: CASPastFall[]): number {
  const covered = (f: CASPastFall) =>
    f.value_before / (f.value_before + f.not_counted.reduce((sum, n) => sum + n.value, 0));
  const loss = (f: CASPastFall) => 1 - f.value_low / f.value_before;
  const score = (f: CASPastFall) => (covered(f) >= 0.5 ? 1 + loss(f) : covered(f));
  return falls.reduce((best, fall, i) => (score(fall) > score(falls[best]) ? i : best), 0);
}
