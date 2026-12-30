import type { PortfolioAnalysisResponse } from "@/types/portfolioAnalysis";

export interface CASMatchedHolding {
  fund_id: number;
  scheme_name: string;
  isin: string;
  plan: "direct" | "regular";
  market_value: number;
  weight_pct: number;
}

export interface CASUnmatchedHolding {
  scheme_name: string;
  isin: string;
  market_value: number;
  reason: string;
}

export interface CASPurchaseBehavior {
  purchase_count: number;
  sip_installment_count: number;
  lumpsum_count: number;
  first_purchase_date: string | null;
  latest_purchase_date: string | null;
  lowest_purchase_nav: number | null;
  highest_purchase_nav: number | null;
  average_purchase_nav: number | null;
}

export interface CASTransactionActivity {
  transaction_type: string;
  count: number;
  total_amount: number;
}

export interface CASSipConsistency {
  installment_count: number;
  first_installment_date: string | null;
  latest_installment_date: string | null;
  average_gap_days: number | null;
  min_gap_days: number | null;
  max_gap_days: number | null;
  gap_consistency_pct: number | null;
}

export interface CASSchemeOverview {
  fund_id: number;
  scheme_name: string;
  isin: string;
  plan: "direct" | "regular";
  invested_amount: number;
  realized_gain: number;
  remaining_units: number;
  weighted_average_purchase_nav: number | null;
  current_nav: number | null;
  current_nav_date: string | null;
  current_value: number | null;
  unrealized_gain: number | null;
  scheme_xirr_pct: number | null;
  weight_pct: number | null;
  gain: number | null;
  contribution_to_gain_pct: number | null;
  purchase_behavior: CASPurchaseBehavior;
  sip_consistency: CASSipConsistency | null;
}

export interface CASUnmatchedScheme {
  isin: string;
  scheme_name: string;
}

export interface CASConcentrationSummary {
  top1_pct: number;
  top3_pct: number;
  top5_pct: number;
  top10_pct: number;
  hhi: number;
  hhi_label: "diversified" | "moderate_concentration" | "high_concentration";
  count: number | null;
}

export interface CASAllocationSlice {
  label: string;
  value: number;
  weight_pct: number;
}

export interface CASPortfolioStructure {
  scheme_concentration: CASConcentrationSummary;
  amc_concentration: CASConcentrationSummary;
  category_concentration: CASConcentrationSummary;
  asset_allocation: CASAllocationSlice[];
  equity_style_allocation: CASAllocationSlice[];
  amc_allocation: CASAllocationSlice[];
  category_allocation: CASAllocationSlice[];
}

export interface CASHoldingPeriodBucket {
  label: string;
  value: number;
  weight_pct: number;
}

export interface CASHoldingPeriodSummary {
  open_weighted_avg_days: number | null;
  open_value_by_bucket: CASHoldingPeriodBucket[];
  realized_avg_days: number | null;
  realized_median_days: number | null;
  realized_consumption_count: number;
}

export interface CASDrawdownEpisode {
  max_drawdown_pct: number;
  peak_date: string;
  trough_date: string;
  recovered: boolean;
  recovery_date: string | null;
  recovery_duration_days: number | null;
}

export interface CASTimeWeightedReturn {
  cumulative_twr_pct: number | null;
  annualized_twr_pct: number | null;
  volatility_pct: number | null;
  max_drawdown_pct: number | null;
  drawdown_peak_date: string | null;
  drawdown_trough_date: string | null;
  drawdown_recovery_date: string | null;
  drawdown_recovered: boolean | null;
  drawdown_episodes: CASDrawdownEpisode[];
  priced_scheme_count: number;
  start_date: string | null;
  end_date: string | null;
}

export interface CASCapitalGainLot {
  purchase_date: string;
  units: number;
  current_value: number;
  unrealized_gain: number;
  holding_period_days: number;
  classification: "LTCG" | "STCG" | null;
  applicable_rate_pct: number | null;
  tax_if_realized_today: number | null;
  tax_basis: string;
}

export type CASCapitalGainsBucketKey = "STCG" | "LTCG" | "slab_rate_dependent" | "indeterminate";

export interface CASCapitalGainsBucket {
  lot_count: number;
  unrealized_gain: number;
  tax_if_realized_today: number;
}

export interface CASCapitalGainsSummary {
  by_bucket: Record<CASCapitalGainsBucketKey, CASCapitalGainsBucket>;
  total_tax_if_realized_today: number;
  equity_ltcg_exemption_note: string | null;
  lots: CASCapitalGainLot[];
}

export interface CASBenchmarkComparison {
  available: boolean;
  reason: string | null;
  portfolio_return_pct: number | null;
  benchmark_blended_return_pct: number | null;
  excess_return_pct: number | null;
  benchmark_coverage_pct: number | null;
  benchmark_names: string[];
  start_date: string | null;
  end_date: string | null;
}

export interface CASRegimeInvestment {
  regime_name: string;
  regime_type: string;
  invested_amount: number;
  purchase_count: number;
  weight_pct: number;
}

export interface CASInvestmentTiming {
  regime_breakdown: CASRegimeInvestment[];
  total_classified_invested_amount: number;
  unclassified_invested_amount: number;
  unclassified_purchase_count: number;
  methodology_note: string;
}

export interface CASPastFall {
  market_start_date: string;
  market_end_date: string;
  value_before: number;
  value_low: number;
  low_date: string;
  recovered_on: string | null;
  points: { date: string; value: number }[];
  funds: { fund_id: number; scheme_name: string; isin: string; value_before: number; value_low: number }[];
  not_counted: { fund_id: number; scheme_name: string; isin: string; value: number }[];
}

export interface CASInvestorBehavior {
  investing_since: string | null;
  last_activity_date: string | null;
  investing_span_days: number | null;
  total_switched_amount: number;
  switch_ratio_pct: number | null;
  total_redeemed_amount: number;
  redemption_ratio_pct: number | null;
}

export interface CASPortfolioComplexity {
  scheme_count: number;
  amc_count: number;
  category_count: number;
  asset_class_count: number;
  folio_count: number;
  complexity_score: number;
  complexity_label: "Simple" | "Moderate" | "Complex" | "Highly Complex";
}

export type CASInsightSeverity = "informational" | "notable" | "significant";

export interface CASInsight {
  category: string;
  severity: CASInsightSeverity;
  message: string;
}

export interface CASHealthCheck {
  data_completeness_pct: number | null;
  priced_scheme_count: number;
  total_referenced_scheme_count: number;
  significant_count: number;
  notable_count: number;
  informational_count: number;
  summary: string;
}

export interface CASOverviewResponse {
  total_invested: number;
  total_current_value: number;
  total_realized_gain: number;
  total_unrealized_gain: number;
  total_gain: number;
  portfolio_xirr_pct: number | null;
  matched_scheme_count: number;
  per_scheme: CASSchemeOverview[];
  unmatched_schemes: CASUnmatchedScheme[];
  structure: CASPortfolioStructure | null;
  holding_period: CASHoldingPeriodSummary;
  capital_gains: CASCapitalGainsSummary;
  time_weighted_return: CASTimeWeightedReturn;
  benchmark_comparison: CASBenchmarkComparison;
  transaction_activity: CASTransactionActivity[];
  investment_timing: CASInvestmentTiming;
  /** Missing until the backend that works it out is live. */
  past_falls?: CASPastFall[];
  investor_behavior: CASInvestorBehavior;
  complexity: CASPortfolioComplexity;
  look_through_analysis: PortfolioAnalysisResponse | null;
  insights: CASInsight[];
  health_check: CASHealthCheck;
}

export interface CASParseResponse {
  as_of_date: string | null;
  matched_holdings: CASMatchedHolding[];
  unmatched_holdings: CASUnmatchedHolding[];
  total_market_value: number;
  matched_market_value: number;
  overview: CASOverviewResponse | null;
  disclaimer: string;
}

export interface CASNewScheme {
  fund_id: number;
  scheme_name: string;
  isin: string;
  current_value: number;
}

export interface CASExitedScheme {
  fund_id: number;
  scheme_name: string;
  isin: string;
  previous_value: number;
}

export interface CASSchemeChange {
  fund_id: number;
  scheme_name: string;
  isin: string;
  previous_value: number;
  current_value: number;
  value_change: number;
  previous_weight_pct: number | null;
  current_weight_pct: number | null;
  weight_pct_change: number | null;
}

export interface CASAllocationDrift {
  label: string;
  previous_weight_pct: number;
  current_weight_pct: number;
  weight_pct_change: number;
}

export interface CASComparisonResponse {
  previous_as_of_date: string | null;
  current_as_of_date: string | null;
  dates_swapped: boolean;
  span_days: number | null;

  total_invested_previous: number;
  total_invested_current: number;
  total_invested_change: number;
  total_current_value_previous: number;
  total_current_value_current: number;
  total_current_value_change: number;
  total_gain_previous: number;
  total_gain_current: number;
  total_gain_change: number;
  portfolio_xirr_pct_previous: number | null;
  portfolio_xirr_pct_current: number | null;

  new_schemes: CASNewScheme[];
  exited_schemes: CASExitedScheme[];
  scheme_changes: CASSchemeChange[];
  asset_allocation_drift: CASAllocationDrift[];

  previous_unmatched_schemes: CASUnmatchedScheme[];
  current_unmatched_schemes: CASUnmatchedScheme[];
  disclaimer: string;
}
