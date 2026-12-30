/** Sums behind the calculators. Growth is a yearly rate the reader picks;
 * a month grows by the twelfth root of it, so 10% a year is exactly 10%
 * after twelve months. Monthly money goes in at the start of each month. */

// AMFI Best Practice Circular 109 (1 Nov 2023), written for fund houses,
// lets calculators offer rates from 2% to 13% and no higher. We keep to it.
export const MIN_GROWTH = 2;
export const MAX_GROWTH = 13;
export const START_GROWTH = 10;

export interface YearRow {
  year: number;
  putIn: number;
  value: number;
}

export function growOnce(amount: number, growthPct: number, years: number): number {
  return amount * (1 + growthPct / 100) ** years;
}

/** One row per year for a start amount plus a monthly amount, which can
 * rise by `stepUpPct` at the end of each year. */
export function yearByYear({
  start = 0,
  monthly = 0,
  growthPct,
  years,
  stepUpPct = 0,
}: {
  start?: number;
  monthly?: number;
  growthPct: number;
  years: number;
  stepUpPct?: number;
}): YearRow[] {
  const monthGrowth = (1 + growthPct / 100) ** (1 / 12);
  const rows: YearRow[] = [];
  let value = start;
  let putIn = start;
  let amount = monthly;
  for (let year = 1; year <= years; year++) {
    for (let month = 0; month < 12; month++) {
      value = (value + amount) * monthGrowth;
      putIn += amount;
    }
    rows.push({ year, putIn, value });
    amount *= 1 + stepUpPct / 100;
  }
  return rows;
}

/** The monthly amount, rounded up to a whole rupee, that reaches `target`.
 * 0 when the money already saved could get there without more. */
export function monthlyForGoal(target: number, saved: number, growthPct: number, years: number): number {
  const gap = target - growOnce(saved, growthPct, years);
  if (gap <= 0) return 0;
  const perRupee = yearByYear({ monthly: 1, growthPct, years })[years - 1].value;
  return Math.ceil(gap / perRupee);
}
