import type { NavPoint } from "@/types/fund";

export interface MonthlyRow {
  /** "2025-03" */
  month: string;
  fund: number;
  market: number | null;
}

/** Month number counted from year 0, so neighbouring months differ by 1. */
const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;

const monthKey = (index: number) => `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;

/** Last value recorded in each month. */
function monthEndValues(points: NavPoint[]): Map<string, number> {
  const values = new Map<string, number>();
  for (const point of [...points].sort((a, b) => a.date.localeCompare(b.date))) {
    values.set(point.date.slice(0, 7), point.value);
  }
  return values;
}

/** The latest month only counts once its data reaches the month's end (give
 * or take a weekend); a part-month would not compare with the others. */
function unfinishedMonth(points: NavPoint[]): string | null {
  const latest = points.reduce((max, p) => (p.date > max ? p.date : max), "");
  if (!latest) return null;
  const [year, month, day] = latest.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return daysInMonth - day > 2 ? latest.slice(0, 7) : null;
}

/** Return over `span` months, measured at every month-end: 1 gives monthly
 * returns, 12 gives 1-year rolling returns. */
export function returnsByMonth(fund: NavPoint[], market: NavPoint[], span: 1 | 12): MonthlyRow[] {
  const fundEnds = monthEndValues(fund);
  const marketEnds = monthEndValues(market);
  const skip = unfinishedMonth(fund);
  const rows: MonthlyRow[] = [];
  for (const [month, end] of fundEnds) {
    if (month === skip) continue;
    const startMonth = monthKey(monthIndex(month) - span);
    const start = fundEnds.get(startMonth);
    if (start === undefined) continue;
    const marketStart = marketEnds.get(startMonth);
    const marketEnd = marketEnds.get(month);
    rows.push({
      month,
      fund: (end / start - 1) * 100,
      market: marketStart !== undefined && marketEnd !== undefined ? (marketEnd / marketStart - 1) * 100 : null,
    });
  }
  return rows;
}

export interface MonthlyStats {
  months: number;
  compared: number;
  beat: number;
  averageGap: number | null;
  best: MonthlyRow | null;
  worst: MonthlyRow | null;
}

export function summarise(rows: MonthlyRow[]): MonthlyStats {
  const gaps = rows.flatMap((r) => (r.market === null ? [] : [r.fund - r.market]));
  const sorted = [...rows].sort((a, b) => a.fund - b.fund);
  return {
    months: rows.length,
    compared: gaps.length,
    beat: gaps.filter((g) => g > 0).length,
    averageGap: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null,
    best: sorted.at(-1) ?? null,
    worst: sorted[0] ?? null,
  };
}

export function monthLabel(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}
