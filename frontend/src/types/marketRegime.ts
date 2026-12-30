// Mirrors backend/app/schemas/market_regime.py

export interface IndexReturns {
  name: string;
  description: string;
  as_of_date: string;
  return_1m_pct: number | null;
  return_1y_pct: number | null;
  /** Per year. */
  return_5y_pct: number | null;
}

export interface MarketPulsePeriod {
  name: string;
  regime_type: string;
  start_date: string;
  end_date: string | null;
  change_pct: number;
  other_indices: { name: string; change_pct: number }[];
}

export interface MarketPulse {
  indices: IndexReturns[];
  periods: MarketPulsePeriod[];
  market_index: string;
  methodology_note: string;
  disclaimer: string;
}

export interface RegimeBehavior {
  regime_name: string;
  regime_type: string;
  start_date: string;
  end_date: string | null;
  market_change_pct: number | null;
  fund_available: boolean;
  fund_return_pct: number | null;
  fund_volatility_pct: number | null;
  fund_max_drawdown_pct: number | null;
  benchmark_available: boolean;
  benchmark_return_pct: number | null;
  excess_return_pct: number | null;
  outperformed: boolean | null;
  summary: string;
}

export interface MarketRegimeBehaviorResponse {
  regimes: RegimeBehavior[];
  regimes_with_comparison: number;
  regimes_outperformed: number;
  methodology_note: string;
  disclaimer: string;
}
