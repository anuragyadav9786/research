/** Turns AMFI's category text ("Equity Scheme - Large Cap Fund") into a
 * short label and one plain sentence for the Simple fund page. Order
 * matters: the first match wins. */
const PLAIN_CATEGORIES: [RegExp, string, string][] = [
  [/fof|fund of funds/i, "Fund of funds", "Invests your money in other funds."],
  [/gold/i, "Gold", "Follows the price of gold."],
  [/silver/i, "Silver", "Follows the price of silver."],
  [/index|etf/i, "Follows an index", "Copies a market index instead of picking its own investments."],
  [/arbitrage/i, "Arbitrage", "Tries to earn from small price gaps between two markets."],
  [/hybrid|balanced|dynamic asset|multi asset|equity savings/i, "Mixed", "Splits your money between company shares and other investments, such as lending."],
  [/elss|tax saver/i, "Tax saving", "Buys company shares. Your money is locked in for 3 years."],
  [/large\s*(&|and)\s*mid/i, "Large and mid companies", "Puts your money in big and medium-sized companies."],
  [/large cap/i, "Large companies", "Puts most of your money in India's biggest companies."],
  [/mid cap/i, "Medium companies", "Puts most of your money in medium-sized companies."],
  [/small cap/i, "Small companies", "Puts most of your money in smaller companies, which can rise and fall sharply."],
  [/multi cap/i, "All company sizes", "Spreads your money across big, medium and small companies."],
  [/flexi cap/i, "Any company size", "The fund chooses how much goes to big, medium and small companies."],
  [/focused/i, "Few companies", "Puts your money in a small number of companies."],
  [/sectoral|thematic/i, "One theme", "Sticks to one industry or theme, so it is riskier than a broad fund."],
  [/liquid|overnight|money market/i, "Short-term lending", "Lends your money for very short periods."],
  [/debt|gilt|bond|duration/i, "Lending", "Lends your money to governments and companies."],
  [/equity|value|contra|dividend/i, "Company shares", "Buys shares of companies."],
];

export function plainCategory(category: string): { label: string; description: string } | null {
  const match = PLAIN_CATEGORIES.find(([pattern]) => pattern.test(category));
  return match ? { label: match[1], description: match[2] } : null;
}

const TINTS: [RegExp, string][] = [
  [/^(Gold|Mixed)$/, "bg-amber-900 text-amber-300"],
  [/^Silver$/, "bg-slate-800 text-slate-300"],
  [/^Follows an index$/, "bg-sky-100 text-sky-800"],
  [/lending$/i, "bg-violet-100 text-violet-700"],
  [/^(Fund of funds|Arbitrage)$/, "bg-fuchsia-100 text-fuchsia-800"],
];

/** A label's colours by broad kind of fund. Funds that buy company shares,
 * and anything unknown, get the site's blue. Green and orange are left out
 * because they mean gains and falls. */
export function categoryTint(category: string): string {
  const label = plainCategory(category)?.label ?? "";
  return TINTS.find(([pattern]) => pattern.test(label))?.[1] ?? "bg-indigo-900 text-indigo-300";
}

const PLAIN_GROUPS: Record<string, string> = {
  Equity: "Company shares",
  Hybrid: "Mixed",
  Debt: "Lending",
  "Index Funds & ETFs": "Index funds and ETFs",
  "Fund of Funds": "Fund of funds",
  "Retirement, Children & Life Cycle": "Retirement and children",
  Other: "Other",
};

/** Plain names for the category groups the fund list filters by. */
export function plainGroup(group: string): string {
  return PLAIN_GROUPS[group] ?? group;
}

/** A category chip reads in plain words, with the official term after it so
 * people who know the term can still find it. */
export function categoryChip(group: string, name: string): string {
  const plain = plainCategory(`${group} ${name}`)?.label;
  const generic = [plainGroup(group), "Company shares", "Lending", "Mixed", "Follows an index"];
  return plain && !generic.includes(plain) && plain.toLowerCase() !== name.toLowerCase() ? `${plain} · ${name}` : name;
}
