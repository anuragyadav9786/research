import type { MixFund, PricePerMonth } from "@/types/fundMix";

/** The sums behind "Build a portfolio". They run in the browser, so changing
 * a share or an amount asks the server for nothing. */

export const MAX_FUNDS = 5;
export type Way = "once" | "monthly" | "rising";
export const YEARS_SIMPLE = [3, 5, 10];
export const YEARS_DETAILED = [1, 3, 5, 7, 10];
export const YEARLY_RISE = 0.1;
/** Fewer start months than this say little about luck. */
export const MIN_STARTS = 12;

/** Months are counted from January 2013, when Direct plans began. */
export type Month = number;
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthName = (month: Month) => `${MONTH_NAMES[month % 12]} ${2013 + Math.floor(month / 12)}`;
/** The fall of early 2020 began in this month. */
const FEB_2020: Month = 85;

export interface Series {
  first: Month;
  prices: number[];
}

export function toSeries(data: PricePerMonth | undefined): Series | null {
  if (!data?.first_month || data.prices.length < 2) return null;
  const [year, month] = data.first_month.split("-").map(Number);
  return { first: (year - 2013) * 12 + month - 1, prices: data.prices };
}

export const lastMonth = (series: Series): Month => series.first + series.prices.length - 1;

/* ---- Shares ---- */

/** Whole numbers that add up to 100, any remainder going to the first funds. */
export const equalShares = (count: number) =>
  Array.from({ length: count }, (_, i) => Math.floor(100 / count) + (i < 100 % count ? 1 : 0));

export const sumOf = (shares: number[]) => shares.reduce((sum, share) => sum + share, 0);

/** The same proportions in whole numbers that add up to `total`. What rounding
 * down leaves over goes to the shares that lost the most by it. */
export function fitShares(shares: number[], total = 100): number[] {
  const sum = sumOf(shares);
  if (sum === 0) return shares.length ? fitShares(shares.map(() => 1), total) : [];
  const exact = shares.map((share) => (share * total) / sum);
  const fitted = exact.map(Math.floor);
  const mostLost = exact.map((share, i) => ({ i, lost: share - fitted[i] })).sort((a, b) => b.lost - a.lost || a.i - b.i);
  const left = total - sumOf(fitted);
  for (const { i } of mostLost.slice(0, left)) fitted[i] += 1;
  return fitted;
}

/** Makes room for one more fund with an equal part, keeping the others in
 * proportion to each other. */
export function withNewFund(shares: number[]): number[] {
  if (shares.length === 0) return [100];
  const part = Math.round(100 / (shares.length + 1));
  return [...fitShares(shares, 100 - part), part];
}

export const SHARE_STEP = 5;
/** The next multiple of five up or down, so 33% goes to 35% or 30%. */
export function stepShare(share: number, up: boolean): number {
  const next = up ? Math.floor(share / SHARE_STEP) + 1 : Math.ceil(share / SHARE_STEP) - 1;
  return Math.max(0, Math.min(100, next * SHARE_STEP));
}

/* ---- Results ---- */

export interface Part {
  series: Series;
  share: number;
}

export interface Plan {
  way: Way;
  amount: number;
}

export interface Run {
  start: Month;
  value: number;
  /** Return a year, in per cent. */
  yearly: number;
}

const paid = (plan: Plan, k: number) =>
  plan.way === "rising" ? plan.amount * (1 + YEARLY_RISE) ** Math.floor(k / 12) : plan.amount;

export function putIn(plan: Plan, months: number): number {
  if (plan.way === "once") return plan.amount;
  let total = 0;
  for (let k = 0; k < months; k++) total += paid(plan, k);
  return total;
}

const priceIn = ({ first, prices }: Series, month: Month) => prices[month - first];
const totalShare = (mix: Part[]) => sumOf(mix.map((part) => part.share));

/** The monthly rate at which the payments grow to `value`, found by halving. */
function yearlyRate(plan: Plan, months: number, value: number): number {
  const payments = Array.from({ length: months }, (_, k) => paid(plan, k));
  let [low, high] = [-0.5, 0.5];
  for (let i = 0; i < 34; i++) {
    const rate = (low + high) / 2;
    let grown = 0;
    for (const payment of payments) grown = (grown + payment) * (1 + rate);
    if (grown < value) low = rate;
    else high = rate;
  }
  return (1 + low) ** 12 - 1;
}

/** Invests from `start` for `months`. Every payment is split by share, then
 * left alone. */
export function run(mix: Part[], plan: Plan, start: Month, months: number): Run {
  const total = totalShare(mix);
  let value = 0;
  for (const { series, share } of mix) {
    const end = priceIn(series, start + months);
    if (plan.way === "once") {
      value += (plan.amount * share * end) / total / priceIn(series, start);
    } else {
      for (let k = 0; k < months; k++) value += (paid(plan, k) * share * end) / total / priceIn(series, start + k);
    }
  }
  const yearly = plan.way === "once" ? (value / plan.amount) ** (12 / months) - 1 : yearlyRate(plan, months, value);
  return { start, value, yearly: yearly * 100 };
}

/** What the money was worth at the start of each month, from `start` on. With
 * monthly investing it opens at nothing, and each figure is from just before
 * that month's payment. The last one is what `run` gives. */
export function growth(mix: Part[], plan: Plan, start: Month, months: number): number[] {
  const total = totalShare(mix);
  const values: number[] = Array(months + 1).fill(0);
  for (const { series, share } of mix) {
    let units = plan.way === "once" ? (plan.amount * share) / total / priceIn(series, start) : 0;
    for (let k = 0; k <= months; k++) {
      const price = priceIn(series, start + k);
      values[k] += units * price;
      if (plan.way !== "once") units += (paid(plan, k) * share) / total / price;
    }
  }
  return values;
}

export interface Piece {
  putIn: number;
  value: number;
  /** Its part of the whole at the end, in per cent. */
  nowPct: number;
}

/** What each fund did with its own part of the money. */
export function pieces(mix: Part[], plan: Plan, start: Month, months: number): Piece[] {
  const total = totalShare(mix);
  const each = mix.map((part) => {
    const own = { ...plan, amount: (plan.amount * part.share) / total };
    return { putIn: putIn(own, months), value: own.amount > 0 ? run([part], own, start, months).value : 0 };
  });
  const value = each.reduce((sum, piece) => sum + piece.value, 0);
  return each.map((piece) => ({ ...piece, nowPct: (piece.value / value) * 100 }));
}

/* ---- Month by month ---- */

export interface MixMonth {
  month: Month;
  /** Change of the whole portfolio, as a part: 0.01 is 1%. */
  change: number;
  /** The same for the index. Null when it has no price for the month. */
  market: number | null;
  /** Each fund's own change, and how much of the portfolio's came from it. */
  funds: { change: number; added: number }[];
}

const changeIn = ({ first, prices }: Series, month: Month) => prices[month - first] / prices[month - first - 1] - 1;
const hasChange = (ends: Series, month: Month) => month > ends.first && month <= lastMonth(ends);

/** The last `count` months, or as many as every fund has. Each fund's change
 * counts by its share in every month, so a month's bar does not depend on how
 * far back the graph goes, or on new money. `ends` holds month-end prices. */
export function mixMonths(mix: { ends: Series; share: number }[], market: Series | null, count: number): MixMonth[] {
  const total = sumOf(mix.map((part) => part.share));
  const last = Math.min(...mix.map((part) => lastMonth(part.ends)));
  const first = Math.max(last - count + 1, ...mix.map((part) => part.ends.first + 1));
  const months: MixMonth[] = [];
  for (let month = first; month <= last; month++) {
    const funds = mix.map(({ ends, share }) => {
      const change = changeIn(ends, month);
      return { change, added: (change * share) / total };
    });
    months.push({
      month,
      change: sumOf(funds.map((fund) => fund.added)),
      market: market && hasChange(market, month) ? changeIn(market, month) : null,
      funds,
    });
  }
  return months;
}

/** One result for every start month from `from` that has ended by `end`. */
export function everyStart(mix: Part[], plan: Plan, from: Month, end: Month, months: number): Run[] {
  const runs: Run[] = [];
  for (let start = from; start + months <= end; start++) runs.push(run(mix, plan, start, months));
  return runs;
}

export function spreadOfRuns(runs: Run[]): { worst: number; usual: number; best: number } {
  const sorted = runs.map((r) => r.yearly).sort((a, b) => a - b);
  const half = sorted.length >> 1;
  const usual = sorted.length % 2 ? sorted[half] : (sorted[half] + sorted[half - 1]) / 2;
  return { worst: sorted[0], usual, best: sorted[sorted.length - 1] };
}

export const startsFor = (from: Month, end: Month, years: number) => Math.max(0, end - years * 12 - from + 1);

/* ---- Risk ---- */

export interface Ride {
  fallPct: number;
  fallFrom: Month;
  fallTo: Month;
  /** Months from the lowest point back to where it was. Null while still below. */
  monthsBack: number | null;
  worstYear: { pct: number; year: number } | null;
  losingMonthsPct: number;
  swingPct: number | null;
}

/** One-time money, left alone from `from` to `end`. */
export function ride(mix: Part[], from: Month, end: Month): Ride {
  const total = totalShare(mix);
  const values: number[] = [];
  for (let m = from; m <= end; m++) {
    values.push(mix.reduce((sum, p) => sum + ((p.share / total) * priceIn(p.series, m)) / priceIn(p.series, from), 0));
  }

  let top = 0;
  let fall = { change: 0, top: 0, low: 0 };
  values.forEach((value, i) => {
    if (value >= values[top]) top = i;
    const change = value / values[top] - 1;
    if (change < fall.change) fall = { change, top, low: i };
  });
  const back = values.findIndex((value, i) => i > fall.low && value >= values[fall.top]);

  let worstYear: Ride["worstYear"] = null;
  for (let year = Math.ceil(from / 12); year * 12 + 12 <= end; year++) {
    const pct = (values[year * 12 + 12 - from] / values[year * 12 - from] - 1) * 100;
    if (!worstYear || pct < worstYear.pct) worstYear = { pct, year: 2013 + year };
  }

  const changes = values.slice(1).map((value, i) => value / values[i] - 1);
  const mean = changes.reduce((sum, c) => sum + c, 0) / changes.length;
  const variance = changes.reduce((sum, c) => sum + (c - mean) ** 2, 0) / (changes.length - 1);
  return {
    fallPct: fall.change * 100,
    fallFrom: from + fall.top,
    fallTo: from + fall.low,
    monthsBack: back < 0 ? null : back - fall.low,
    worstYear,
    losingMonthsPct: (changes.filter((c) => c < 0).length / changes.length) * 100,
    swingPct: changes.length >= 12 ? Math.sqrt(variance * 12) * 100 : null,
  };
}

export const missesFallOf2020 = (from: Month) => from > FEB_2020;

/* ---- What the mix holds ---- */

export interface Slice {
  name: string;
  pct: number;
}

export interface Holdings {
  /** Per cent of the mix whose companies are known. */
  covered: number;
  inCompaniesPct: number;
  sizes: Slice[];
  companies: Slice[];
  topFivePct: number;
  industries: Slice[];
}

export interface HeldPart {
  fund: MixFund;
  share: number;
}

const canSeeCompanies = (fund: MixFund) => fund.holdings.length > 0 && !fund.holds_funds;
const SIZE_NAMES: [string, string][] = [
  ["large_cap", "Large companies"],
  ["mid_cap", "Mid-sized"],
  ["small_cap", "Small"],
];
const IN_COMPANIES = new Set(["large_cap", "mid_cap", "small_cap", "other_shares", "foreign_investments"]);

function biggest(totals: Map<string, number>, count: number): Slice[] {
  return [...totals]
    .map(([name, pct]) => ({ name, pct }))
    .sort((a, b) => b.pct - a.pct)
    .slice(0, count);
}

const plainName = (name: string) =>
  name
    .replace(/[\s*#$@^~]+$/, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+(limited|ltd\.?)$/i, "");

/** Added up over the part of the mix whose companies are known. */
export function lookInside(mix: HeldPart[]): Holdings {
  const known = mix.filter(({ fund }) => canSeeCompanies(fund));
  const covered = known.reduce((sum, { share }) => sum + share, 0);
  const sizes = new Map<string, number>();
  const industries = new Map<string, number>();
  const byCompany = new Map<number, Slice>();
  let inCompaniesPct = 0;
  for (const { fund, share } of known) {
    for (const holding of fund.holdings) {
      if (!IN_COMPANIES.has(holding.size)) continue;
      const pct = (holding.weight_pct * share) / covered;
      inCompaniesPct += pct;
      sizes.set(holding.size, (sizes.get(holding.size) ?? 0) + pct);
      if (holding.industry) industries.set(holding.industry, (industries.get(holding.industry) ?? 0) + pct);
      const company = byCompany.get(holding.id);
      if (company) company.pct += pct;
      else byCompany.set(holding.id, { name: plainName(holding.name), pct });
    }
  }
  const companies = [...byCompany.values()].sort((a, b) => b.pct - a.pct).slice(0, 5);
  const listed = SIZE_NAMES.map(([key, name]) => ({ name, pct: sizes.get(key) ?? 0 }));
  const rest = 100 - listed.reduce((sum, s) => sum + s.pct, 0);
  return {
    covered,
    inCompaniesPct,
    sizes: [...listed, { name: "Everything else", pct: rest }].filter((s) => s.pct >= 0.5),
    companies,
    topFivePct: companies.reduce((sum, c) => sum + c.pct, 0),
    industries: biggest(industries, 5),
  };
}

/** How much two funds hold in common, as on the Compare page: for each thing
 * both hold, the smaller of the two weights. */
export function overlapPct(a: MixFund, b: MixFund): number | null {
  if (a.holdings.length === 0 || b.holdings.length === 0) return null;
  const weights = new Map(b.holdings.map((h) => [h.id, h.weight_pct]));
  return a.holdings.reduce((sum, h) => sum + Math.min(h.weight_pct, weights.get(h.id) ?? 0), 0);
}

/* ---- The four checks ---- */

/** Past these, a check says "Look closer". Overlap is the Compare page's own
 * line for "low". About three in four active share funds stay below the spread
 * and cost limits (December 2026). The fall limit is a choice. */
export const LIMITS = { overlapPct: 20, topFivePct: 30, industryPct: 25, extraFallPct: 2, feePct: 1.3 };

export type Verdict = "good" | "closer" | "partly" | "unchecked";

export interface Check {
  question: string;
  verdict: Verdict;
  answer: string;
  detail: string;
}

export const listed = (names: string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
export const monthsText = (n: number) => (n === 1 ? "1 month" : `${n} months`);

function overlapCheck(mix: HeldPart[]): Check {
  const question = "Do the funds overlap?";
  if (mix.length < 2) {
    return { question, verdict: "unchecked", answer: "One fund", detail: "Add a second fund to spread your money." };
  }
  const pairs = mix
    .flatMap(({ fund: a }, i) => mix.slice(i + 1).map(({ fund: b }) => ({ a, b, pct: overlapPct(a, b) })))
    .filter((pair): pair is { a: MixFund; b: MixFund; pct: number } => pair.pct !== null)
    .sort((x, y) => y.pct - x.pct);
  const missing = mix.filter(({ fund }) => fund.holdings.length === 0).map(({ fund }) => fund.name);
  const gap = missing.length ? ` We cannot check ${listed(missing)} yet.` : "";
  const top = pairs[0];
  if (!top) {
    return {
      question,
      verdict: "unchecked",
      answer: "Not known",
      detail: `We do not have enough holdings to compare them.${gap}`,
    };
  }
  if (top.pct >= LIMITS.overlapPct) {
    return {
      question,
      verdict: "closer",
      answer: `${Math.round(top.pct)}% shared`,
      detail: `${top.a.name} and ${top.b.name} hold many of the same things.${gap}`,
    };
  }
  return {
    question,
    verdict: missing.length ? "partly" : "good",
    answer: "Little overlap",
    detail: `No two of them share more than ${Math.ceil(top.pct)}% of what they hold.${gap}`,
  };
}

function spreadCheck(mix: HeldPart[], inside: Holdings): Check {
  const question = "Is the money spread out?";
  const unknown = (detail: string): Check => ({ question, verdict: "unchecked", answer: "Not known", detail });
  const covered = Math.round(inside.covered);
  if (covered === 0) {
    const names = mix.map(({ fund }) => fund.name);
    return unknown(`We do not know which companies ${listed(names)} ${names.length > 1 ? "hold" : "holds"}.`);
  }
  if (covered < 50) return unknown(`We know the companies for only ${covered}% of this mix.`);
  const [company, industry] = [inside.companies[0], inside.industries[0]];
  if (inside.inCompaniesPct < 25 || !company || !industry) {
    return { ...unknown("Most of this mix is not in company shares, so this check does not fit it."), answer: "Does not apply" };
  }
  const past = inside.topFivePct > LIMITS.topFivePct || industry.pct > LIMITS.industryPct;
  return {
    question,
    verdict: past ? "closer" : covered < 100 ? "partly" : "good",
    answer: `${Math.round(inside.topFivePct)}% in 5 companies`,
    detail:
      `The biggest is ${company.name}, at ${company.pct.toFixed(1)}%. ` +
      `The biggest industry is ${industry.name}, at ${Math.round(industry.pct)}%.` +
      (covered < 100 ? ` This covers ${covered}% of your mix.` : ""),
  };
}

function fallCheck(mine: Ride, market: Ride | null, from: Month): Check {
  const question = "How far did it fall?";
  const fell = Math.abs(mine.fallPct).toFixed(0);
  const left = (Math.round(100 + mine.fallPct) * 100).toLocaleString("en-IN");
  const misses = missesFallOf2020(from);
  const past = market !== null && mine.fallPct < market.fallPct - LIMITS.extraFallPct;
  const back =
    mine.monthsBack === null ? "It has not climbed back yet." : `It took ${monthsText(mine.monthsBack)} to climb back.`;
  return {
    question,
    verdict: past ? "closer" : market === null || misses ? "partly" : "good",
    answer: mine.fallPct < 0 ? `−${fell}%` : "No fall",
    detail:
      (market ? `The Nifty 500 fell ${Math.abs(market.fallPct).toFixed(0)}%. ` : "") +
      (mine.fallPct < 0
        ? `From ${monthName(mine.fallFrom)} to ${monthName(mine.fallTo)}, ₹10,000 became ₹${left}. ${back}`
        : "It never ended a month lower.") +
      (misses ? ` We have no prices before ${monthName(from)}, so the big fall of 2020 is missing.` : ""),
  };
}

function costCheck(mix: HeldPart[]): Check {
  const question = "What does it cost?";
  const missing = mix.filter(({ fund }) => fund.fee_pct === null).map(({ fund }) => fund.name);
  if (missing.length) {
    return { question, verdict: "unchecked", answer: "Not known", detail: `We do not have the fee for ${listed(missing)}.` };
  }
  const total = mix.reduce((sum, { share }) => sum + share, 0);
  const fee = mix.reduce((sum, { fund, share }) => sum + (fund.fee_pct ?? 0) * share, 0) / total;
  return {
    question,
    verdict: fee > LIMITS.feePct ? "closer" : "good",
    answer: `${fee.toFixed(2)}% a year`,
    detail: `₹${Math.round(Number(fee.toFixed(2)) * 100)} a year on every ₹10,000. It is already taken off the results above.`,
  };
}

export function fourChecks(mix: HeldPart[], inside: Holdings, mine: Ride, market: Ride | null, from: Month): Check[] {
  return [overlapCheck(mix), spreadCheck(mix, inside), fallCheck(mine, market, from), costCheck(mix)];
}

/* ---- The address ---- */

export interface Settings {
  funds: { id: number; share: number }[];
  way: Way;
  amount: number;
  years: number;
}

export const START_AMOUNTS: Record<Way, number> = { once: 300000, monthly: 5000, rising: 5000 };
export const MAX_AMOUNT = 1e8;

export const BUILDER = "/portfolio/build";

/** Reads "?funds=12-40,7-60&way=once&amount=300000&years=5". Anything that
 * does not make sense is ignored. */
export function readSettings(params: Record<string, string | string[] | undefined>): Settings {
  const text = (key: string) => (typeof params[key] === "string" ? params[key] : "");
  const seen = new Set<number>();
  let funds = text("funds")
    .split(",")
    .map((pair) => pair.split("-").map(Number))
    .filter(([id, share]) => {
      if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(share) || share < 0 || share > 100) return false;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .map(([id, share]) => ({ id, share }))
    .slice(0, MAX_FUNDS);
  // Shares that do not make 100 yet are kept: someone may still be at it.
  if (sumOf(funds.map((f) => f.share)) === 0) {
    const shares = equalShares(funds.length);
    funds = funds.map((f, i) => ({ ...f, share: shares[i] }));
  }
  const way = (["once", "monthly", "rising"] as const).find((w) => w === text("way")) ?? "once";
  const amount = Number(text("amount"));
  const years = Number(text("years"));
  return {
    funds,
    way,
    amount: Number.isInteger(amount) && amount > 0 && amount <= MAX_AMOUNT ? amount : START_AMOUNTS[way],
    years: YEARS_DETAILED.includes(years) ? years : 5,
  };
}

export function mixPath({ funds, way, amount, years }: Settings): string {
  if (funds.length === 0) return BUILDER;
  return `${BUILDER}?funds=${funds.map((f) => `${f.id}-${f.share}`).join(",")}&way=${way}&amount=${amount}&years=${years}`;
}
