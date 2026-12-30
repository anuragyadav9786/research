// Mirrors backend/app/schemas/funds.py — kept hand-in-sync since the
// backend doesn't currently publish a generated client. If this drifts,
// runtime response validation would need to move to a shared schema
// (e.g. generating types from the OpenAPI schema at /openapi.json) rather
// than trusting these types blindly forever.

export interface VariantSummary {
  id: number;
  plan: "direct";
  option: "growth";
  amfi_code: string | null;
  isin: string | null;
  latest_nav: number | null;
  latest_nav_date: string | null;
}

export interface FundSummary {
  id: number;
  scheme_name: string;
  category: string;
  amc_id: number;
  amc_name: string;
  fund_family_name: string;
  benchmark_name: string | null;
}

/** The figures are null when we do not have them. */
export interface FundListItem extends FundSummary {
  growth_3y_pct: number | null;
  fee_pct: number | null;
}

export interface AmfiBenchmarkReturns {
  as_of_date: string;
  benchmark_name: string;
  /** Per cent a year, Direct plan against benchmark. */
  periods: { years: number; fund_pct: number; benchmark_pct: number }[];
}

/** Per cent a year. `total` is the sum of the other four. */
export interface PlanFees {
  base: number;
  brokerage: number;
  transaction: number;
  levies: number;
  total: number;
}

export interface FundFees {
  as_of_date: string;
  direct: PlanFees;
}

export interface FundDetail extends FundSummary {
  /** Missing while an older backend is still running. */
  fees?: FundFees | null;
  amfi_returns?: AmfiBenchmarkReturns | null;
  variants: VariantSummary[];
  /** Nobody has opened this fund yet, so its past prices are not loaded. */
  history_pending?: boolean;
}

export interface FundListResponse {
  items: FundListItem[];
  has_more: boolean;
}

export interface ReturnWindow {
  available: boolean;
  cagr_pct: number | null;
  start_date: string | null;
  end_date: string | null;
  reason: string | null;
  /** Only set when reason === "scheme_too_young" — see the matching field
   * in backend/app/schemas/funds.py for why this is never presented as a
   * verified launch/inception date. */
  earliest_nav_date: string | null;
}

export interface ReturnsResponse {
  as_of_date: string | null;
  windows: Record<"1y" | "3y" | "5y" | "7y" | "10y", ReturnWindow>;
  disclaimer: string;
}

export interface RiskResponse {
  available: boolean;
  reason: string | null;
  observations_used: number;
  risk_free_rate_pct: number;
  volatility_pct: number | null;
  downside_deviation_pct: number | null;
  sharpe_ratio: number | null;
  sortino_ratio: number | null;
  upside_capture_pct: number | null;
  downside_capture_pct: number | null;
  beta: number | null;
  jensen_alpha_pct: number | null;
  /** Missing in answers kept from before these figures existed. */
  up_months?: number | null;
  up_months_ahead?: number | null;
  down_months?: number | null;
  down_months_ahead?: number | null;
  disclaimer: string;
}

export interface RollingReturnDistribution {
  count: number;
  min: number | null;
  p10: number | null;
  p25: number | null;
  median: number | null;
  p75: number | null;
  p90: number | null;
  max: number | null;
}

export interface BenchmarkConsistency {
  aligned_windows: number;
  beat_rate_pct: number | null;
  avg_excess_return: number | null;
  median_excess_return: number | null;
  worst_relative_return: number | null;
}

export interface RollingReturnsResponse {
  window_years: number;
  available: boolean;
  reason: string | null;
  distribution: RollingReturnDistribution;
  benchmark_consistency: BenchmarkConsistency | null;
  disclaimer: string;
}

export type SipFrequency = "daily" | "weekly" | "monthly";

export interface InvestmentValueWindow {
  available: boolean;
  reason: string | null;
  start_date: string | null;
  end_date: string | null;
  earliest_nav_date: string | null;
  lumpsum_invested: number | null;
  lumpsum_value: number | null;
  sip_invested: number | null;
  sip_value: number | null;
  sip_installments: number | null;
  total_value: number | null;
}

export interface InvestmentValueResponse {
  as_of_date: string | null;
  windows: Record<"1y" | "3y" | "5y" | "7y" | "10y", InvestmentValueWindow>;
  disclaimer: string;
}

export interface DrawdownResponse {
  available: boolean;
  reason: string | null;
  max_drawdown_pct: number | null;
  peak_date: string | null;
  peak_nav: number | null;
  trough_date: string | null;
  trough_nav: number | null;
  recovered: boolean | null;
  recovery_date: string | null;
  recovery_duration_days: number | null;
  disclaimer: string;
}

export interface CategoryBenchmarkResponse {
  available: boolean;
  reason: string | null;
  category: string;
  growth_funds_included: number;
  risk_funds_included: number;
  /** False: the figures run from the fund's first price instead. */
  covers_three_years: boolean;
  fund_max_drawdown_pct: number | null;
  fund_volatility_pct: number | null;
  avg_cagr_3y_pct: number | null;
  avg_max_drawdown_pct: number | null;
  avg_volatility_pct: number | null;
  benchmark_name: string | null;
  benchmark_cagr_3y_pct: number | null;
  benchmark_max_drawdown_pct: number | null;
  benchmark_volatility_pct: number | null;
  /** "no_benchmark_mapped" | "data_unavailable" | "insufficient_history" | null */
  benchmark_reason: string | null;
  disclaimer: string;
}

export interface DiscoveryFilterSummary {
  key: string;
  label: string;
  criterion: string;
}

export interface DiscoveryFiltersResponse {
  filters: DiscoveryFilterSummary[];
}

export interface DiscoveryFundEntry {
  id: number;
  scheme_name: string;
  category: string;
  amc_name: string;
  metric_label: string;
  metric_value: number;
}

export interface DiscoverFundsResponse {
  filter: string;
  label: string;
  criterion: string;
  funds_scanned: number;
  items: DiscoveryFundEntry[];
  disclaimer: string;
}

export const SCREENER_PERIODS = ["1m", "3m", "6m", "1y", "3y", "5y"] as const;
export type ScreenerPeriod = (typeof SCREENER_PERIODS)[number];

export interface FundScreenerPeriodReturn {
  return_pct: number | null;
  status: "VALID" | "DATA_UNAVAILABLE";
  anchor_date: string | null;
}

export interface FundScreenerEntry {
  id: number;
  scheme_name: string;
  category: string;
  amc_name: string;
  returns: Record<ScreenerPeriod, FundScreenerPeriodReturn>;
}

export interface FundScreenerResponse {
  as_of_date: string | null;
  sort_by: ScreenerPeriod;
  sort_dir: "asc" | "desc";
  total_eligible: number;
  items: FundScreenerEntry[];
  disclaimer: string;
}

export interface NavPoint {
  date: string;
  value: number;
}

export interface NavHistoryResponse {
  variant: VariantSummary;
  benchmark_name: string | null;
  fund_points: NavPoint[];
  benchmark_points: NavPoint[];
  disclaimer: string;
}

export interface IntelligenceResponse {
  fund: FundDetail;
  variant: VariantSummary;
  returns: ReturnsResponse;
  risk: RiskResponse;
  rolling_3y: RollingReturnsResponse;
  drawdown: DrawdownResponse;
  disclaimer: string;
}

export interface CategoryGroup {
  group: string;
  count: number;
  sub_categories: { name: string; count: number }[];
}
