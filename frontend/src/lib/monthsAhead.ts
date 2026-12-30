import type { RiskResponse } from "@/types/fund";

export interface MonthsAhead {
  key: "up" | "down";
  /** Months the market moved this way. */
  months: number;
  /** Of those, months the fund did better than the market. */
  ahead: number;
}

/** How often a fund beat its index in rising and in falling months. Empty
 * when there is no index or under a year of shared history. */
export function monthsAhead(risk: RiskResponse | null): MonthsAhead[] {
  if (!risk) return [];
  const rows: MonthsAhead[] = [
    { key: "up", months: risk.up_months ?? 0, ahead: risk.up_months_ahead ?? 0 },
    { key: "down", months: risk.down_months ?? 0, ahead: risk.down_months_ahead ?? 0 },
  ];
  return rows.filter((row) => row.months > 0);
}
