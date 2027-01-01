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

