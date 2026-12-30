import { formatNumber, formatPct } from "@/lib/format";
import type { RollingReturnDistribution } from "@/types/fund";

export interface MetricZone {
  /** Upper bound of this zone, in the metric's own units. Zones are given
   * in ascending order; the last zone's `to` must equal `scaleMax`. */
  to: number;
  colorClass: string;
}

export interface MetricInterpretation {
  /** Tier 1 — always-visible plain-English read of the number. */
  sentence: string;
  /** Tier 2 — the shared-scale bar this value gets positioned on. */
  scaleMin: number;
  scaleMax: number;
  zones: MetricZone[];
}

// Each sentence says what the number means, without grading the fund. The
// scale's shades only help to place the number; they are not verdicts.
const SHADES = ["bg-indigo-500/15", "bg-indigo-500/30", "bg-indigo-500/45", "bg-indigo-500/60"];

function scale(scaleMin: number, scaleMax: number, steps: number[]) {
  const bounds = [...steps, scaleMax];
  return { scaleMin, scaleMax, zones: bounds.map((to, i) => ({ to, colorClass: SHADES[i] })) };
}

function riskAdjusted(value: number, name: string, swings: string): string {
  const read =
    value < 0
      ? "it earned less than a risk-free investment over this period"
      : `for each point of ${swings}, it earned ${formatNumber(value)} points more than a risk-free investment`;
  return `${name} of ${formatNumber(value)} — ${read}.`;
}

export function interpretSharpe(value: number | null): MetricInterpretation | null {
  if (value === null) return null;
  return { sentence: riskAdjusted(value, "Sharpe ratio", "volatility"), ...scale(-1, 3, [0, 1, 2]) };
}

export function interpretSortino(value: number | null): MetricInterpretation | null {
  if (value === null) return null;
  return { sentence: riskAdjusted(value, "Sortino ratio", "downside volatility"), ...scale(-1, 4, [0, 1, 2.5]) };
}

export function interpretVolatility(value: number | null): MetricInterpretation | null {
  if (value === null) return null;
  return {
    sentence: `Annualized volatility of ${formatNumber(value)}% — how widely its returns have swung around their average, up and down.`,
    ...scale(0, 40, [10, 20]),
  };
}

export function interpretDownsideDeviation(value: number | null): MetricInterpretation | null {
  if (value === null) return null;
  return {
    sentence: `Downside deviation of ${formatNumber(value)}% — only the down-moves counted, unlike volatility above which counts both directions.`,
    ...scale(0, 30, [7, 15]),
  };
}

export function interpretUpsideCapture(value: number | null): MetricInterpretation | null {
  if (value === null) return null;
  return {
    sentence: `Upside capture of ${formatNumber(value, 1)}% — in months the benchmark rose, the fund's average move was ${formatNumber(value, 0)}% of the benchmark's.`,
    ...scale(0, 200, [80, 100, 130]),
  };
}

export function interpretDownsideCapture(value: number | null): MetricInterpretation | null {
  if (value === null) return null;
  return {
    sentence: `Downside capture of ${formatNumber(value, 1)}% — in months the benchmark fell, the fund's average move was ${formatNumber(value, 0)}% of the benchmark's.`,
    ...scale(0, 200, [70, 100, 130]),
  };
}

export function interpretBeta(value: number | null): MetricInterpretation | null {
  if (value === null) return null;
  const read =
    value < 0.85
      ? "tends to move less than the benchmark, in both directions"
      : value < 1.15
        ? "tends to move roughly in line with the benchmark"
        : "tends to move more than the benchmark, in both directions";
  return { sentence: `Beta of ${formatNumber(value)} — ${read}.`, ...scale(0, 2, [0.85, 1.15]) };
}

export function interpretJensenAlpha(value: number | null): MetricInterpretation | null {
  if (value === null) return null;
  const read =
    value < 0
      ? "it earned less than its market risk alone would suggest"
      : "it earned more than its market risk alone would suggest";
  return { sentence: `Jensen's alpha of ${formatPct(value)} — ${read} (CAPM).`, ...scale(-8, 8, [-2, 0, 2]) };
}

export function interpretMaxDrawdown(value: number | null): MetricInterpretation | null {
  if (value === null) return null;
  return {
    sentence: `Peak-to-trough drawdown of ${formatPct(value)} — the largest fall from a high point to the low that followed.`,
    ...scale(-60, 0, [-40, -25, -10]),
  };
}

export function interpretRollingReturns(
  distribution: RollingReturnDistribution,
  windowYears: number,
  beatRatePct: number | null,
): string {
  const { min, median, max } = distribution;
  if (min === null || max === null || median === null) {
    return `Not enough NAV history for a ${windowYears}-year rolling window yet.`;
  }
  const base = `Over rolling ${windowYears}-year holding periods, this fund's annualized return ranged from ${formatPct(min)} to ${formatPct(max)}, with a typical (median) outcome of ${formatPct(median)}.`;
  if (beatRatePct === null) return base;
  return `${base} It beat its benchmark in ${formatNumber(beatRatePct, 0)}% of those windows.`;
}

// Fund → Category → Benchmark context (product-upgrade brief Section 5):
// a neutral "the fund's X was higher/lower/about the same as Y" clause,
// never a verdict ("better"/"worse") — the reader draws their own
// conclusion from the comparison, this only states what the numbers show.
function neutralComparisonClause(
  fundValue: number,
  otherValue: number,
  metricNoun: string,
  contextName: string,
  { higherIsLarger = true }: { higherIsLarger?: boolean } = {},
): string {
  const diff = fundValue - otherValue;
  // Below this, the two numbers are close enough that "larger"/"smaller"
  // would overstate a difference that's really just noise.
  if (Math.abs(diff) < 0.05) {
    return `The fund's ${metricNoun} was about the same as ${contextName} during the analysed period.`;
  }
  const isLarger = higherIsLarger ? diff > 0 : diff < 0;
  return `The fund experienced a ${isLarger ? "larger" : "smaller"} ${metricNoun} than ${contextName} during the analysed period.`;
}

export function drawdownContextSentence(
  coversThreeYears: boolean,
  fundValue: number,
  categoryAvg: number | null,
  categoryLabel: string,
  benchmarkValue: number | null,
  benchmarkName: string | null,
): string | null {
  const noun = coversThreeYears ? "3-year maximum drawdown" : "maximum drawdown";
  const clauses: string[] = [];
  // Drawdown is a negative percentage — a numerically *lower* (more
  // negative) fund value is the *larger* drawdown, the opposite of CAGR/
  // volatility's plain "higher number reads as larger" convention.
  if (categoryAvg !== null) {
    clauses.push(
      neutralComparisonClause(fundValue, categoryAvg, noun, `its ${categoryLabel} category average`, {
        higherIsLarger: false,
      }),
    );
  }
  if (benchmarkValue !== null && benchmarkName !== null) {
    clauses.push(
      neutralComparisonClause(fundValue, benchmarkValue, noun, `its benchmark, ${benchmarkName}`, {
        higherIsLarger: false,
      }),
    );
  }
  return clauses.length > 0 ? clauses.join(" ") : null;
}

export function cagrContextSentence(
  fundValue: number,
  categoryAvg: number | null,
  categoryLabel: string,
  benchmarkValue: number | null,
  benchmarkName: string | null,
): string | null {
  const clauses: string[] = [];
  if (categoryAvg !== null) {
    clauses.push(neutralComparisonClause(fundValue, categoryAvg, "3-year annualised return", `its ${categoryLabel} category average`));
  }
  if (benchmarkValue !== null && benchmarkName !== null) {
    clauses.push(neutralComparisonClause(fundValue, benchmarkValue, "3-year annualised return", `its benchmark, ${benchmarkName}`));
  }
  return clauses.length > 0 ? clauses.join(" ") : null;
}

export function volatilityContextSentence(
  coversThreeYears: boolean,
  fundValue: number,
  categoryAvg: number | null,
  categoryLabel: string,
  benchmarkValue: number | null,
  benchmarkName: string | null,
): string | null {
  const noun = coversThreeYears ? "3-year volatility" : "volatility";
  const clauses: string[] = [];
  if (categoryAvg !== null) {
    clauses.push(neutralComparisonClause(fundValue, categoryAvg, noun, `its ${categoryLabel} category average`));
  }
  if (benchmarkValue !== null && benchmarkName !== null) {
    clauses.push(neutralComparisonClause(fundValue, benchmarkValue, noun, `its benchmark, ${benchmarkName}`));
  }
  return clauses.length > 0 ? clauses.join(" ") : null;
}
