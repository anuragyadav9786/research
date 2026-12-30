import type { FundSummary } from "@/types/fund";

/** What a suggestion shows. */
export type FundSuggestion = Pick<FundSummary, "id" | "scheme_name" | "category" | "amc_name">;

/** id, fund name, category, fund house: kept short because all are sent. */
export type FundNameRow = [number, string, string, string];

export interface FundName extends FundSuggestion {
  /** The name as matched: lower case, no punctuation. */
  plain: string;
  /** `plain` without spaces, so "smallcap" finds "Small Cap". */
  joined: string;
  house: string;
}

function simplify(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

let loading: Promise<FundName[]> | null = null;

/** Fetches the list once per visit. A failed fetch is tried again next time. */
export function loadFundNames(): Promise<FundName[]> {
  loading ??= fetch("/fund-names")
    .then(async (response) => {
      if (!response.ok) throw new Error("Fund names unavailable");
      const rows: FundNameRow[] = await response.json();
      return rows.map(([id, scheme_name, category, amc_name]) => {
        const plain = simplify(scheme_name);
        const house = simplify(amc_name).replace(/ mutual fund$/, "");
        return { id, scheme_name, category, amc_name, plain, joined: plain.replaceAll(" ", ""), house };
      });
    })
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}

/** Shorter words would match by accident across two words of a name. */
const JOINED_MIN_LETTERS = 5;

/** Lower is better; null is no match. */
function rank(fund: FundName, term: string, words: string[]): number | null {
  if (fund.plain.startsWith(term)) return 0;
  if (` ${fund.plain}`.includes(` ${term}`)) return 1;
  const startsWord = words.every((w) => ` ${fund.plain}`.includes(` ${w}`));
  if (startsWord) return 2;
  const inName = (w: string) => fund.plain.includes(w) || (w.length >= JOINED_MIN_LETTERS && fund.joined.includes(w));
  if (words.every(inName)) return 3;
  // "PPFAS flexi" is the fund house and part of the name.
  if (words.every((w) => inName(w) || ` ${fund.house}`.includes(` ${w}`))) return 4;
  return null;
}

/** Alphabetical, except that for scattered words the shorter name is likelier:
 * "nippon small" is the small cap fund before the "Nifty Smallcap 250" one. */
function tieBreak(score: number, a: FundName, b: FundName): number {
  const byLength = score >= 2 ? a.plain.length - b.plain.length : 0;
  return byLength || (a.plain < b.plain ? -1 : 1);
}

/** Funds with every typed word, in any order, best match first. */
export function matchFundNames(funds: FundName[], query: string, limit: number): FundSuggestion[] {
  const term = simplify(query);
  if (!term) return [];
  const words = term.split(" ");
  return funds
    .flatMap((fund) => {
      const score = rank(fund, term, words);
      return score === null ? [] : [{ fund, score }];
    })
    .sort((a, b) => a.score - b.score || tieBreak(a.score, a.fund, b.fund))
    .slice(0, limit)
    .map(({ fund }) => fund);
}
