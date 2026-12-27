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
