import type { NavPoint } from "@/types/fund";

export interface YearComparison {
  year: number;
  fundPct: number;
  marketPct: number;
}

/** Last value recorded in December of each year — the start and end points
 * for a calendar-year return. */
function yearEndValues(points: NavPoint[]): Map<number, number> {
  const values = new Map<number, number>();
  const latestYear = Math.max(...points.map((p) => Number(p.date.slice(0, 4))));
  for (const point of [...points].sort((a, b) => a.date.localeCompare(b.date))) {
    const year = Number(point.date.slice(0, 4));
    // The latest year on file may still be running, so it never counts.
    if (year < latestYear && point.date.slice(5, 7) === "12") values.set(year, point.value);
  }
  return values;
}

/** Fund and benchmark returns for up to the last `count` completed calendar
 * years that both have data for. */
export function lastCalendarYears(fund: NavPoint[], market: NavPoint[], count = 3): YearComparison[] {
  if (fund.length === 0 || market.length === 0) return [];
  const fundEnds = yearEndValues(fund);
  const marketEnds = yearEndValues(market);
  const years: YearComparison[] = [];
  for (const [year, fundEnd] of fundEnds) {
    const fundStart = fundEnds.get(year - 1);
    const marketStart = marketEnds.get(year - 1);
    const marketEnd = marketEnds.get(year);
    if (fundStart === undefined || marketStart === undefined || marketEnd === undefined) continue;
    years.push({
      year,
      fundPct: (fundEnd / fundStart - 1) * 100,
      marketPct: (marketEnd / marketStart - 1) * 100,
    });
  }
  return years.sort((a, b) => a.year - b.year).slice(-count);
}
