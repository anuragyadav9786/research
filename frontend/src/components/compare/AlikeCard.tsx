import { SimpleCard } from "@/components/fund/simple/SimpleCard";
import { formatDate } from "@/lib/format";
import { plainHoldingName, sharePct } from "@/lib/plainHoldings";
import { plainCategory } from "@/lib/plainCategory";
import type { FundDetail } from "@/types/fund";
import type { OverlapResponse } from "@/types/overlap";

const TITLE = "How alike are these two funds?";
const SHOWN = 5;

const VERDICTS: Record<string, string> = {
  low_overlap: "They own mostly different things.",
  moderate_overlap: "They share a fair part of their investments.",
  high_overlap: "They own mostly the same things, so having both spreads your money less than it may seem.",
};

function Unknown({ children }: { children: React.ReactNode }) {
  return (
    <SimpleCard title={TITLE} subtitle="We cannot show this yet">
      <p className="mt-4 text-sm text-slate-400">{children}</p>
    </SimpleCard>
  );
}

export function AlikeCard({ overlap, funds }: { overlap: OverlapResponse | null; funds: [FundDetail, FundDetail] }) {
  if (!overlap) return <Unknown>We could not load what these funds own. Please try again.</Unknown>;
  if (!overlap.available || overlap.weighted_overlap_pct === null) {
    const missing = [
      overlap.as_of_date_a ? null : overlap.fund_a.scheme_name,
      overlap.as_of_date_b ? null : overlap.fund_b.scheme_name,
    ].filter(Boolean);
    return <Unknown>We do not have the list of investments of {missing.join(" or ") || "one of these funds"}.</Unknown>;
  }

  const pct = overlap.weighted_overlap_pct;
  const holdsFunds = funds.some((fund) => plainCategory(fund.category)?.label === "Fund of funds");
  // A fund of funds lists the funds it buys, not what those funds own.
  if (holdsFunds && pct < 20) {
    return <Unknown>At least one of these puts its money in other funds, and we cannot look inside those.</Unknown>;
  }

  const verdict =
    overlap.common_securities_count === 0 ? "They have no investments in common." : VERDICTS[overlap.overlap_label ?? ""];
  const dates =
    overlap.as_of_date_a === overlap.as_of_date_b
      ? `What each owned on ${formatDate(overlap.as_of_date_a)}`
      : `${overlap.fund_a.scheme_name} on ${formatDate(overlap.as_of_date_a)}, ${overlap.fund_b.scheme_name} on ${formatDate(overlap.as_of_date_b)}`;

  return (
    <SimpleCard title={TITLE} subtitle={dates}>
      <p className="mt-4 text-4xl font-bold tabular-nums">{sharePct(pct)}</p>
      <p className="mt-1">of their money is in the same investments. {verdict}</p>
      <div className="mt-3 h-4 rounded-full bg-slate-800" aria-hidden>
        <div className="h-4 rounded-full bg-indigo-500" style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      {overlap.common_holdings.length > 0 && (
        <table className="mt-5 w-full text-sm">
          <caption className="pb-2 text-left font-semibold">Biggest ones they share</caption>
          <thead>
            <tr className="text-left align-bottom text-xs text-slate-500">
              <th className="pb-1 font-normal">Investment</th>
              <th className="w-1/4 pb-1 pl-2 text-right font-normal">{overlap.fund_a.scheme_name}</th>
              <th className="w-1/4 pb-1 pl-2 text-right font-normal">{overlap.fund_b.scheme_name}</th>
            </tr>
          </thead>
          <tbody>
            {overlap.common_holdings.slice(0, SHOWN).map((h, i) => (
              <tr key={i} className="border-t border-slate-800">
                <td className="break-words py-2">{plainHoldingName(h.security_name)}</td>
                <td className="py-2 pl-2 text-right tabular-nums">{sharePct(h.weight_a)}</td>
                <td className="py-2 pl-2 text-right tabular-nums">{sharePct(h.weight_b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </SimpleCard>
  );
}
