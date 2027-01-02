/** A yearly cost has two parts: the fund house's own fee, and what the fund
 * spends on buying and selling, with taxes. AMFI states both as a yearly
 * rate, so a new fund's first purchases can make the total look enormous. */

/** Above this many per cent a year, the trading part needs explaining. */
const HIGH_TRADING = 1;

/** Splits a total in per cent, rounded as it is shown so that the parts always
 * add up. With `amount` the parts are whole rupees on that much money. */
export function feeParts(total: number, own: number, amount?: number): { own: number; trading: number } {
  const places = amount === undefined ? 100 : 1;
  const show = (pct: number) => Math.round((amount === undefined ? pct : (amount * pct) / 100) * places);
  const [all, house] = [show(total), Math.min(show(own), show(total))];
  return { own: house / places, trading: (all - house) / places };
}

export const isHighTrading = (trading: number) => trading > HIGH_TRADING;
