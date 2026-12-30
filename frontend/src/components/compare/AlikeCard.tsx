import { SimpleCard } from "@/components/fund/simple/SimpleCard";
import { formatDate } from "@/lib/format";
import { alikeResult } from "@/lib/fundOverlap";
import { plainHoldingName, sharePct } from "@/lib/plainHoldings";
import type { FundDetail } from "@/types/fund";
import type { OverlapResponse } from "@/types/overlap";

const TITLE = "How alike are these two funds?";
const SHOWN = 5;

function Unknown({ children }: { children: React.ReactNode }) {
  return (
    <SimpleCard title={TITLE} subtitle="We cannot show this yet">
      <p className="mt-4 text-sm text-slate-400">{children}</p>
    </SimpleCard>
  );
}

export function AlikeCard({ overlap, funds }: { overlap: OverlapResponse | null; funds: [FundDetail, FundDetail] }) {
  const { pct, text } = alikeResult(overlap, funds);
  if (!overlap || pct === null) return <Unknown>{text}</Unknown>;

  const dates =
    overlap.as_of_date_a === overlap.as_of_date_b
      ? `What each owned on ${formatDate(overlap.as_of_date_a)}`
      : `${overlap.fund_a.scheme_name} on ${formatDate(overlap.as_of_date_a)}, ${overlap.fund_b.scheme_name} on ${formatDate(overlap.as_of_date_b)}`;

  return (
    <SimpleCard title={TITLE} subtitle={dates}>
      <p className="mt-4 text-4xl font-bold tabular-nums">{sharePct(pct)}</p>
      <p className="mt-1">of their money is in the same investments. {text}</p>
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
