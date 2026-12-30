export interface MonthlyPrices {
  /** "2013-01". Null when there is no usable price. */
  first_month: string | null;
  prices: number[];
}

export interface MixHolding {
  id: number;
  name: string;
  industry: string | null;
  size: string;
  weight_pct: number;
}

export interface MixFund extends MonthlyPrices {
  id: number;
  name: string;
  category: string;
  history_pending: boolean;
  fee_pct: number | null;
  holdings_date: string | null;
  holds_funds: boolean;
  holdings: MixHolding[];
}
