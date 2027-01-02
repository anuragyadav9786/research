/** One page per kind of fund under /funds. Google cannot open the filtered
 * lists on /research, so these are the pages it can show for "large cap
 * funds" and the like. No imports, so that `npm test` can run this file.
 *
 * As in the guides, facts must hold for years: limits that SEBI or the tax
 * rules can change are described, not quoted. */
export interface FundKind {
  slug: string;
  /** As people search for it, used in a sentence: "small cap funds". */
  name: string;
  /** For a link that stands on its own. */
  label: string;
  /** The backend's names for it. */
  group: string;
  sub?: string;
  /** One sentence, for the top of the page and for search results. */
  summary: string;
  buys: string;
  moves: string;
  compare: string;
}

export const FUND_KINDS: FundKind[] = [
  {
    slug: "large-cap",
    name: "large cap funds",
    label: "Large cap",
    group: "Equity",
    sub: "Large Cap",
    summary: "Large cap funds put most of your money in India’s biggest companies.",
    buys: "Shares of the biggest companies on the share market, such as large banks, software firms and oil companies. SEBI’s rules say which companies count as large.",
    moves: "Big companies usually swing less than small ones, but these funds still fall when the market falls, and the fall can last for years.",
    compare: "Most of these funds choose from the same short list of companies, so many own nearly the same shares. Cost makes a bigger difference when funds are this alike.",
  },
  {
    slug: "mid-cap",
    name: "mid cap funds",
    label: "Mid cap",
    group: "Equity",
    sub: "Mid Cap",
    summary: "Mid cap funds put most of your money in medium-sized companies.",
    buys: "Shares of companies that come after the biggest ones in size. Many are well known in their own business but are still growing.",
    moves: "They tend to rise and fall more than large cap funds. After a big fall, they can take longer to come back.",
    compare: "Look at the worst months as well as the growth. Two funds can end at the same place after very different rides.",
  },
  {
    slug: "small-cap",
    name: "small cap funds",
    label: "Small cap",
    group: "Equity",
    sub: "Small Cap",
    summary: "Small cap funds put most of your money in smaller companies, which can rise and fall sharply.",
    buys: "Shares of smaller companies. There are many more of them than large ones, so these funds often differ from each other in what they own.",
    moves: "These are among the funds that swing the most. Small companies can lose much of their value in a bad year, and their shares can be hard to sell in a hurry.",
    compare: "Strong recent growth often follows a good time for all small companies, so check how each fund did when the market fell too.",
  },
  {
    slug: "flexi-cap",
    name: "flexi cap funds",
    label: "Flexi cap",
    group: "Equity",
    sub: "Flexi Cap",
    summary: "Flexi cap funds choose freely between big, medium and small companies.",
    buys: "Shares of companies of any size. The fund manager decides how much goes to each size, and can change it at any time.",
    moves: "It depends on the mix. A fund that holds mostly big companies moves much like a large cap fund. One with many small companies swings more.",
    compare: "Two flexi cap funds can be very different inside. Open a fund’s page to see what it owns before you compare its growth.",
  },
  {
    slug: "multi-cap",
    name: "multi cap funds",
    label: "Multi cap",
    group: "Equity",
    sub: "Multi Cap",
    summary: "Multi cap funds must always hold big, medium and small companies.",
    buys: "Shares of companies of all three sizes. Unlike a flexi cap fund, a multi cap fund has to keep a set share of its money in each size.",
    moves: "Because part of the money is always in medium and small companies, they usually swing more than large cap funds.",
    compare: "Compare them with each other rather than with flexi cap funds, which are free to leave small companies when they wish.",
  },
  {
    slug: "large-and-mid-cap",
    name: "large and mid cap funds",
    label: "Large and mid cap",
    group: "Equity",
    sub: "Large & Mid Cap",
    summary: "Large and mid cap funds split your money between big and medium-sized companies.",
    buys: "Shares of big and medium-sized companies, with a set least amount in each.",
    moves: "They usually sit between the two: more swing than a large cap fund, and less than a mid cap fund.",
    compare: "If you already own a large cap or a mid cap fund, check how much the two overlap. You may be buying the same shares twice.",
  },
  {
    slug: "elss-tax-saving",
    name: "ELSS tax saving funds",
    label: "ELSS (tax saving)",
    group: "Equity",
    sub: "ELSS (Tax Saver)",
    summary: "ELSS funds buy company shares, can lower your tax, and lock your money in for 3 years.",
    buys: "Shares of companies, mostly of any size the manager likes. ELSS stands for equity linked savings scheme.",
    moves: "They rise and fall like other share funds. The lock-in does not protect you: your money can be worth less when the 3 years end. With a monthly SIP, each payment is locked in for its own 3 years.",
    compare: "The tax saving depends on which tax system you choose, and not everyone gets it. Tax rules change, so check the current ones first. The saving is the same in every ELSS fund, so it is no reason to pick one over another.",
  },
  {
    slug: "index-funds",
    name: "index funds and ETFs",
    label: "Index funds and ETFs",
    group: "Index Funds & ETFs",
    summary: "Index funds and ETFs copy a market index instead of picking their own investments.",
    buys: "Whatever their index holds. The Nifty 50, for example, is a list of 50 large companies. Other indexes follow smaller companies, one industry, government loans or gold.",
    moves: "They move with their index, up and down. An index of 50 large companies and an index of one industry are very different risks.",
    compare: "Compare funds that copy the same index. They should do nearly the same, so look for a low cost. An ETF is bought and sold on the stock exchange, which needs a demat account.",
  },
  {
    slug: "aggressive-hybrid",
    name: "aggressive hybrid funds",
    label: "Aggressive hybrid",
    group: "Hybrid",
    sub: "Aggressive Hybrid",
    summary: "Aggressive hybrid funds hold mostly company shares, with the rest in lending.",
    buys: "Mostly shares, plus a smaller part that is lent to governments and companies for interest.",
    moves: "The lending part softens the falls a little, but most of the money is in shares, so they can still fall a lot.",
    compare: "Do not let the word “hybrid” suggest safety. Check how much is in shares, and how the fund did in months when the market fell.",
  },
  {
    slug: "balanced-advantage",
    name: "balanced advantage funds",
    label: "Balanced advantage",
    group: "Hybrid",
    sub: "Balanced Advantage",
    summary: "Balanced advantage funds move your money between shares and lending as the market changes.",
    buys: "Shares and loans, in a mix that the fund keeps changing. They are also called dynamic asset allocation funds.",
    moves: "They aim for smaller swings than a share fund. It does not always work: the fund has to guess or calculate when to move, and it can be wrong.",
    compare: "Each fund has its own way of deciding, so they can behave very differently. Look at the months when the market fell, which is when the idea is tested.",
  },
  {
    slug: "multi-asset",
    name: "multi asset funds",
    label: "Multi asset",
    group: "Hybrid",
    sub: "Multi Asset",
    summary: "Multi asset funds spread your money over at least three kinds of investment, often shares, lending and gold.",
    buys: "Usually shares, loans and gold, and sometimes silver or property trusts. At least three of these must each get a set least amount.",
    moves: "The parts do not always fall together, which can soften the ride. In some months they do.",
    compare: "A fund with more gold will look better after gold has risen, and one with more shares after shares have risen. Check the mix before the growth.",
  },
  {
    slug: "arbitrage",
    name: "arbitrage funds",
    label: "Arbitrage",
    group: "Hybrid",
    sub: "Arbitrage",
    summary: "Arbitrage funds try to earn from small price gaps between two markets.",
    buys: "A share in one market, while agreeing to sell it at a slightly higher price in another. The small gap is what they earn. The rest is mostly in short-term lending.",
    moves: "They move very little compared with share funds, though a down month can happen. When the price gaps shrink, so do the returns.",
    compare: "These funds tend to earn much the same as each other, so a small difference in cost matters. Check for a charge if you take money out early.",
  },
  {
    slug: "liquid",
    name: "liquid funds",
    label: "Liquid",
    group: "Debt",
    sub: "Liquid",
    summary: "Liquid funds lend your money for very short periods, up to about three months.",
    buys: "Very short loans to the government, banks and companies.",
    moves: "They are among the steadiest funds, but they are not a bank deposit: returns are not promised, and a borrower can fail to pay.",
    compare: "Returns are close together, so cost matters. A liquid fund that earns clearly more than the rest may be lending to riskier borrowers.",
  },
  {
    slug: "corporate-bond",
    name: "corporate bond funds",
    label: "Corporate bond",
    group: "Debt",
    sub: "Corporate Bond",
    summary: "Corporate bond funds lend most of your money to companies with the best credit ratings.",
    buys: "Loans to companies, called bonds. Most of the money has to go to companies rated as the most likely to pay back.",
    moves: "They usually move less than share funds. They can fall when interest rates rise, because the loans they already hold are then worth less.",
    compare: "Look at cost first, as it comes out of a fairly small return. Then look at the down months, which show how much interest rates hurt the fund.",
  },
  {
    slug: "gilt",
    name: "gilt funds",
    label: "Gilt",
    group: "Debt",
    sub: "Gilt",
    summary: "Gilt funds lend your money to the government.",
    buys: "Loans to the central and state governments, called government securities or gilts.",
    moves: "The government is very unlikely not to pay back, but these funds can still lose money. Many of the loans run for years, so prices fall when interest rates rise.",
    compare: "Strong growth often comes from a time when interest rates were falling, and it can turn around when they rise.",
  },
];

/** The address of a kind's page, or null for a kind without one. */
export function kindPage(group: string, sub?: string): string | null {
  const kind = FUND_KINDS.find((k) => k.group === group && k.sub === sub);
  return kind ? `/funds/${kind.slug}` : null;
}

/** With fewer figures than this, a middle says little about the kind. */
const ENOUGH = 8;

/** The middle of the figures we have, and the two that hold the middle half of
 * them. The lowest and highest are left out on purpose: one odd fund, or one
 * wrong price, would decide them. */
export function spread(figures: (number | null | undefined)[]): { low: number; middle: number; high: number; count: number } | null {
  const known = figures.filter((figure): figure is number => figure != null).sort((a, b) => a - b);
  if (known.length < ENOUGH) return null;
  const at = (share: number) => {
    const place = (known.length - 1) * share;
    const below = Math.floor(place);
    const above = Math.ceil(place);
    return known[below] + (known[above] - known[below]) * (place - below);
  };
  return { low: at(0.25), middle: at(0.5), high: at(0.75), count: known.length };
}
