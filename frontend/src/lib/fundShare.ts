import { formatRupees } from "@/lib/format";
import { MONTH_NAMES, monthName, yearOf, type MonthKey } from "@/lib/fundGraph";

/** What someone has picked on a fund's graph. A shared link carries it, so
 * the page opens the same way for the next person. */
export type GraphTab = "monthly" | "benchmark" | "sip";

export interface GraphView {
  tab: GraphTab;
  /** Months counted back from the newest; "all" for a fund too young for any period. */
  period: number | "custom" | "all";
  /** Only used when the period is custom. */
  from: MonthKey;
  to: MonthKey;
  amount: number;
  sipDay: number;
}

/** What the picture and the message say about that view. */
export interface SharedView {
  view: GraphView;
  /** The months really shown, which can be fewer than were asked for. */
  first: MonthKey;
  last: MonthKey;
  /** True when they are the newest months, so "the last 3 years" is right. */
  newest: boolean;
}

export const MAX_SIP_DAY = 28;
const MAX_AMOUNT = 99_999_999;

export type LinkParams = Record<string, string | string[] | undefined>;

function wholeNumber(text: LinkParams[string], low: number, high: number): number | undefined {
  if (typeof text !== "string" || !/^\d{1,8}$/.test(text)) return undefined;
  const value = Number(text);
  return value >= low && value <= high ? value : undefined;
}

function month(text: LinkParams[string]): MonthKey | undefined {
  const parts = typeof text === "string" ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(text) : null;
  return parts ? Number(parts[1]) * 12 + Number(parts[2]) - 1 : undefined;
}

const monthParam = (key: MonthKey) => `${yearOf(key)}-${String((key % 12) + 1).padStart(2, "0")}`;

/** Reads a link's view. Anything missing or odd is left out. */
export function readView(params: LinkParams): Partial<GraphView> {
  const view: Partial<GraphView> = {};
  if (params.tab === "monthly" || params.tab === "benchmark" || params.tab === "sip") view.tab = params.tab;
  const years = wholeNumber(params.years, 1, 50);
  const from = month(params.from);
  const to = month(params.to);
  if (from !== undefined && to !== undefined && from <= to) Object.assign(view, { period: "custom", from, to });
  else if (years) view.period = years * 12;
  view.amount = wholeNumber(params.amount, 1, MAX_AMOUNT);
  view.sipDay = wholeNumber(params.day, 1, MAX_SIP_DAY);
  return view;
}

export function viewQuery({ tab, period, from, to, amount, sipDay }: GraphView): string {
  const params = new URLSearchParams({ tab });
  if (period === "custom") {
    params.set("from", monthParam(from));
    params.set("to", monthParam(to));
  } else if (period !== "all") params.set("years", String(period / 12));
  if (tab === "sip") {
    params.set("amount", String(amount));
    params.set("day", String(sipDay));
  }
  return params.toString();
}

export function ordinal(day: number): string {
  const ending = day > 10 && day < 14 ? "th" : (["th", "st", "nd", "rd"][day % 10] ?? "th");
  return `${day}${ending}`;
}

function months({ first, last, newest }: SharedView): string {
  const count = last - first + 1;
  if (newest && count % 12 === 0) return count === 12 ? "the last year" : `the last ${count / 12} years`;
  return first === last ? monthName(first) : `${MONTH_NAMES[first % 12]} ${yearOf(first)} to ${monthName(last)}`;
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** The words for a view. They say what the link shows and never give a
 * return: AMFI asks distributors to get the fund house's approval before
 * circulating a named fund's performance. */
export function shareWords(name: string, shared: SharedView | null): { title: string; detail: string; message: string } {
  if (!shared) return { title: "See this fund on ThinkFin", detail: "Open the link for its page", message: `${name}:` };
  const { tab, amount, sipDay } = shared.view;
  const when = months(shared);
  if (tab === "sip") {
    return {
      title: "See how a monthly SIP in this fund did",
      detail: `${formatRupees(amount)} on the ${ordinal(sipDay)} of every month, ${when.startsWith("the last") ? `for ${when}` : when}`,
      message: `${name}, a monthly SIP of ${formatRupees(amount)}:`,
    };
  }
  if (tab === "benchmark") {
    return {
      title: "See this fund against its benchmark",
      detail: `Month by month, ${when.startsWith("the last") ? `over ${when}` : when}`,
      message: `${name}, month by month against its benchmark:`,
    };
  }
  return {
    title: "See how this fund did, month by month",
    detail: `${capital(when)}, up and down months included`,
    message: `${name}, month by month:`,
  };
}

// The graph and the Share button sit in different parts of the page. The
// graph leaves its view here, and the button picks it up when pressed.
let current: SharedView | null = null;

export function setSharedView(view: SharedView | null) {
  current = view;
}

export const getSharedView = () => current;
