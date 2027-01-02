export interface PricePerMonth {
  /** "2013-01". Null when there is no usable price. */
  first_month: string | null;
  prices: number[];
}

/** The first price of each month. */
export interface MonthlyPrices extends PricePerMonth {
  /** The last price of each finished month. Missing from answers a browser
   * kept from before this was added. */
  month_ends?: PricePerMonth;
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
