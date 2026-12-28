export interface FundHouse {
  id: number;
  name: string;
  fund_count: number;
}

export interface HoldingsCheck {
  fund_house: string;
  as_of_date: string;
  ready: {
    scheme_id: number;
    name: string;
    holdings_count: number;
    total_value_rupees: number;
    replaces_saved: boolean;
  }[];
  held_back: { name: string; reasons: string[] }[];
  missing: string[];
  unreadable_files: { file_name: string; reason: string }[];
  fingerprint: string;
}

export interface HoldingsSaved {
  fund_house: string;
  as_of_date: string;
  funds_saved: number;
  holdings_saved: number;
}

export interface HoldingsUploadInput {
  fundHouseId: number;
  /** YYYY-MM */
  month: string;
  files: File[];
}
