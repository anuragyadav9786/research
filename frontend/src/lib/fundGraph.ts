import type { NavHistoryResponse, NavPoint } from "@/types/fund";

/** The sums behind the graph on a fund page. The server turns the price history
 * into FundGraphData once; every tab, period and SIP is then worked out in the
 * browser, so changing one asks the server for nothing. */

/** Months are counted from year 0, so neighbouring months differ by 1. */
export type MonthKey = number;
/** Days are counted from 1 January 1970. */
type Day = number;

export interface FundMonth {
  key: MonthKey;
  /** Last price of the month against the last price of the month before. */
  fund: number;
  /** The same for the benchmark. Null when we do not have it. */
  benchmark: number | null;
}

export interface FundGraphData {
  firstDay: Day;
  /** Days from each price to the next one, and the prices themselves. */
  gaps: number[];
  prices: number[];
  months: FundMonth[];
  /** Why older prices were left out, if they were. */
  cut: "jump" | "gap" | null;
}

const DAY_MS = 86_400_000;
export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December",
];
export const SHORT_MONTHS = MONTH_NAMES.map((name) => name.slice(0, 3));

const toDay = (date: string): Day => Date.parse(`${date.slice(0, 10)}T00:00:00Z`) / DAY_MS;
const firstDayOf = (key: MonthKey): Day => Date.UTC(Math.floor(key / 12), key % 12, 1) / DAY_MS;
export const yearOf = (key: MonthKey) => Math.floor(key / 12);

function monthOfDay(day: Day): MonthKey {
  const date = new Date(day * DAY_MS);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

export const monthName = (key: MonthKey) => `${MONTH_NAMES[key % 12]} ${yearOf(key)}`;
/** "Jan ’26", for the foot of a graph. */
export const tickName = (key: MonthKey) => `${SHORT_MONTHS[key % 12]} ’${String(yearOf(key)).slice(2)}`;

/** "31 Dec 2026", or "31 December 2026" with `names` in full. */
export function dayName(day: Day, names: string[] = SHORT_MONTHS): string {
  const date = new Date(day * DAY_MS);
  return `${date.getUTCDate()} ${names[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/* ---- On the server: from a price history to FundGraphData ---- */

/** Direct plans, the only ones shown, began then. */
const FIRST_DAY = toDay("2013-01-01");
/** The same limits as analytics/fund_mix.py: bigger than any true one-day move
 * in the stored funds, so a larger one is a fault in the old prices. */
const FALSE_JUMP = 0.17;
const SPIKE_RETURN = 0.05;
/** An index can miss a few days around a holiday, but not more. */
const MAX_BENCHMARK_AGE = 5;

interface Price {
  day: Day;
  value: number;
}

const change = (from: number, to: number) => to / from - 1;

/** Leaves out single wrong prices and everything before the last false jump. */
function usablePrices(points: NavPoint[]): { prices: Price[]; jumped: boolean } {
  const all = points
    .map((point) => ({ day: toDay(point.date), value: point.value }))
    .filter(({ day, value }) => day >= FIRST_DAY && value > 0)
    .sort((a, b) => a.day - b.day);
  const prices = all.filter(({ value }, i) => {
    const before = all[i - 1]?.value;
    const after = all[i + 1]?.value;
    if (before === undefined || after === undefined) return true;
    return Math.abs(change(before, value)) <= FALSE_JUMP || Math.abs(change(before, after)) >= SPIKE_RETURN;
  });
  const lastJump = prices.findLastIndex(({ value }, i) => i > 0 && Math.abs(change(prices[i - 1].value, value)) > FALSE_JUMP);
  return { prices: prices.slice(Math.max(0, lastJump)), jumped: lastJump > 0 };
}

/** The latest month counts only once its prices reach its end, give or take a
 * weekend: a part-month would not compare with the others. */
function withoutUnfinishedMonth(prices: Price[]): Price[] {
  const last = prices.at(-1);
  if (!last) return prices;
  const month = monthOfDay(last.day);
  const finished = firstDayOf(month + 1) - 1 - last.day <= 2;
  return finished ? prices : prices.filter(({ day }) => day < firstDayOf(month));
}

function monthEnds(prices: Price[]): Map<MonthKey, Price> {
  return new Map(prices.map((price) => [monthOfDay(price.day), price]));
}

const isWeekday = (day: Day) => ![0, 6].includes(new Date(day * DAY_MS).getUTCDay());

/** The index on a day, or null when our copy of it is too old for that day.
 * Without this, a fund's full month could be set against part of the index's. */
function benchmarkOn(benchmark: Price[], day: Day): number | null {
  const found = benchmark.findLast((point) => point.day <= day);
  if (!found || day - found.day > MAX_BENCHMARK_AGE) return null;
  if (found === benchmark.at(-1)) {
    for (let missed = found.day + 1; missed <= day; missed++) if (isWeekday(missed)) return null;
  }
  return found.value;
}

export function prepareFundGraph(history: NavHistoryResponse): FundGraphData {
  const usable = usablePrices(history.fund_points);
  let prices = withoutUnfinishedMonth(usable.prices);
  let ends = [...monthEnds(prices)];
  // A month with no price at all breaks the chain, so start after the last one.
  const gap = ends.findLastIndex(([key], i) => i > 0 && key - ends[i - 1][0] > 1);
  if (gap > 0) {
    ends = ends.slice(gap);
    prices = prices.filter(({ day }) => day >= firstDayOf(ends[0][0]));
  }

  const benchmark = history.benchmark_points
    .map((point) => ({ day: toDay(point.date), value: point.value }))
    .filter(({ value }) => value > 0)
    .sort((a, b) => a.day - b.day);
  const index = ends.map(([, { day }]) => benchmarkOn(benchmark, day));

  return {
    cut: gap > 0 ? "gap" : usable.jumped ? "jump" : null,
    firstDay: prices[0]?.day ?? 0,
    gaps: prices.slice(1).map(({ day }, i) => day - prices[i].day),
    prices: prices.map(({ value }) => value),
    months: ends.slice(1).map(([key, { value }], i) => {
      const [from, to] = [index[i], index[i + 1]];
      return {
        key,
        fund: change(ends[i][1].value, value),
        benchmark: from !== null && to !== null ? change(from, to) : null,
      };
    }),
  };
}

/* ---- In the browser ---- */

export interface Span {
  from: number;
  to: number;
}

/** The latest unbroken run of months that have the benchmark. */
export function benchmarkSpan(months: FundMonth[]): Span | null {
  const to = months.findLastIndex((month) => month.benchmark !== null);
  if (to < 0) return null;
  const hole = months.findLastIndex((month, i) => i < to && month.benchmark === null);
  return { from: hole + 1, to };
}

export const aboveBenchmark = (month: FundMonth) => month.fund - (month.benchmark ?? 0);

const compound = (changes: number[]) => changes.reduce((total, c) => total * (1 + c), 1) - 1;

export function monthlyFigures(months: FundMonth[]) {
  const sorted = [...months].sort((a, b) => a.fund - b.fund);
  return {
    positive: months.filter((month) => month.fund > 0).length,
    negative: months.filter((month) => month.fund < 0).length,
    best: sorted[sorted.length - 1],
    worst: sorted[0],
    average: months.reduce((sum, month) => sum + month.fund, 0) / months.length,
  };
}

export function benchmarkFigures(months: FundMonth[]) {
  const fell = months.filter((month) => (month.benchmark ?? 0) < 0);
  return {
    beat: months.filter((month) => aboveBenchmark(month) > 0).length,
    fundTotal: compound(months.map((month) => month.fund)),
    benchmarkTotal: compound(months.map((month) => month.benchmark ?? 0)),
    fell: fell.length,
    fellLess: fell.filter((month) => aboveBenchmark(month) > 0).length,
  };
}

export interface SipPoint {
  day: Day;
  worth: number;
  paid: number;
}

export interface SipPurchase {
  day: Day;
  worth: number;
  gain: number;
  /** Return a year. Null for a purchase under a year old. */
  yearly: number | null;
}

export interface Sip {
  points: SipPoint[];
  purchases: SipPurchase[];
  yearly: number | null;
}

/** The yearly rate at which the payments grow to `worth` (XIRR), by halving. */
function yearlyRate(days: Day[], amount: number, end: Day, worth: number): number {
  let [low, high] = [-0.99, 10];
  for (let i = 0; i < 60; i++) {
    const rate = (low + high) / 2;
    const grown = days.reduce((sum, day) => sum + amount * (1 + rate) ** ((end - day) / 365), 0);
    if (grown < worth) low = rate;
    else high = rate;
  }
  return low;
}

/** One payment in every month, at the first price on or after the chosen day:
 * when the market is shut, a real SIP waits for the next open day too. */
export function runSip(data: FundGraphData, span: Span, amount: number, sipDay: number): Sip {
  const days = [data.firstDay];
  for (const gap of data.gaps) days.push(days[days.length - 1] + gap);

  const last = days.findLastIndex((day) => day < firstDayOf(data.months[span.to].key + 1));
  const bought: number[] = [];
  for (let month = span.from; month <= span.to; month++) {
    const wanted = firstDayOf(data.months[month].key) + sipDay - 1;
    const at = days.findIndex((day) => day >= wanted);
    if (at >= 0 && at <= last) bought.push(at);
  }
  if (bought.length === 0) return { points: [], purchases: [], yearly: null };

  const points: SipPoint[] = [];
  let units = 0;
  let paid = 0;
  let next = 0;
  for (let i = bought[0]; i <= last; i++) {
    for (; bought[next] === i; next++) {
      units += amount / data.prices[i];
      paid += amount;
    }
    points.push({ day: days[i], worth: units * data.prices[i], paid });
  }

  const end = days[last];
  const purchases = bought.map((i) => {
    const growth = data.prices[last] / data.prices[i];
    const held = end - days[i];
    return {
      day: days[i],
      worth: amount * growth,
      gain: growth - 1,
      yearly: held >= 365 ? growth ** (365 / held) - 1 : null,
    };
  });
  return {
    points,
    purchases,
    // Under a year, a yearly figure makes a short gain or loss look far bigger.
    yearly: end - days[bought[0]] >= 365
      ? yearlyRate(bought.map((i) => days[i]), amount, end, points[points.length - 1].worth)
      : null,
  };
}

/* ---- Words and figures ---- */

/** "+1.2%". A very small change gets a second decimal, so that it does not
 * read as no change at all. */
export function formatChange(change: number): string {
  const size = Math.abs(change * 100);
  const text = size.toFixed(size < 0.1 ? 2 : 1);
  if (Number(text) === 0) return "0.0%";
  return `${change < 0 ? "−" : "+"}${text}%`;
}

/** Green for a gain and orange for a fall, always beside the sign. */
export const changeColour = (change: number) =>
  formatChange(change) === "0.0%" ? "" : change < 0 ? "text-rose-400" : "text-emerald-400";

/** ₹14,770, ₹9.05 lakh or ₹1.20 crore. */
export function formatMoney(value: number): string {
  if (value < 99_999.5) return `₹${Math.round(value).toLocaleString("en-IN")}`;
  if (value < 9_999_500) return `₹${(value / 1e5).toFixed(2)} lakh`;
  return `₹${(value / 1e7).toFixed(2)} crore`;
}

/* ---- Axes ---- */

/** Round steps (1, 2 or 5 times a power of ten) that cover the range. */
export function axisTicks(low: number, high: number): number[] {
  const rough = (high - low) / 5 || 0.01;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 5, 10].find((size) => size * power >= rough * 0.999) ?? 10) * power;
  const ticks: number[] = [];
  for (let n = Math.ceil(low / step - 1e-9); n <= high / step + 1e-9; n++) ticks.push(n * step);
  return ticks;
}

/** Which months get a name at the foot of a graph, so that names never touch. */
export function monthStep(monthWidth: number): number {
  const short = [1, 2, 3, 6].find((months) => months * monthWidth >= 58);
  return short ?? ([12, 24, 60].find((months) => months * monthWidth >= 42) ?? 120);
}

export const footLabel = (key: MonthKey, step: number) => (step < 12 ? tickName(key) : String(yearOf(key)));
export const dayOfMonthStart = firstDayOf;
