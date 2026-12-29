import { SimpleCard } from "./SimpleCard";
import { formatDate } from "@/lib/format";
import {
  biggestIndustries,
  biggestInvestments,
  companySizes,
  kindsOfInvestment,
  offsetsItsShares,
  plainHoldingName,
  sharePct,
} from "@/lib/plainHoldings";
import type { PortfolioResponse } from "@/types/portfolio";

const SHOWN = 5;

const SIZE_COLORS: Record<string, string> = {
  Large: "bg-indigo-700",
  Mid: "bg-emerald-700",
  Small: "bg-amber-700",
};

export function OwnsCard({ portfolio }: { portfolio: PortfolioResponse | null }) {
  if (!portfolio?.available) {
    return (
      <SimpleCard title="What this fund owns" subtitle="We cannot show this yet">
        <p className="mt-4 text-sm text-slate-400">We do not have this fund&apos;s list of investments.</p>
      </SimpleCard>
    );
  }

  const kinds = kindsOfInvestment(portfolio);
  const biggest = biggestInvestments(portfolio, SHOWN);
  const industries = biggestIndustries(portfolio, 3);
  const sizes = companySizes(portfolio);
  const widest = Math.max(...biggest.map((h) => h.weight_pct));

  return (
    <SimpleCard title="What this fund owns" subtitle={`On ${formatDate(portfolio.as_of_date)}`}>
      {kinds.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2 text-sm">
          {kinds.map((kind) => (
            <li key={kind.label} className="rounded-full bg-slate-900 px-3 py-1">
              {kind.label} <b className="tabular-nums">{sharePct(kind.pct)}</b>
            </li>
          ))}
        </ul>
      )}
      {biggest.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold">Its biggest investments</h3>
          <ul className="mt-2 space-y-3">
            {biggest.map((h) => (
              <li key={h.security_id}>
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0 break-words">{plainHoldingName(h.security_name)}</span>
                  <b className="shrink-0 tabular-nums">{sharePct(h.weight_pct)}</b>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-800" aria-hidden>
                  <div className="h-2 rounded-full bg-indigo-500" style={{ width: `${(h.weight_pct / widest) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {industries.length > 0 && (
        <p className="mt-4 text-sm">
          <b>Biggest industries:</b> {industries.map((i) => `${i.label} ${sharePct(i.pct)}`).join(", ")}
        </p>
      )}
      {sizes.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold">Size of the companies</h3>
          <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-slate-800" aria-hidden>
            {sizes.map((size) => (
              <div key={size.label} className={SIZE_COLORS[size.label] ?? "bg-slate-600"} style={{ width: `${size.pct}%` }} />
            ))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {sizes.map((size) => (
              <li key={size.label} className="flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-sm ${SIZE_COLORS[size.label] ?? "bg-slate-600"}`} aria-hidden />
                {size.label} <b className="tabular-nums">{sharePct(size.pct)}</b>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500">
            Large means India&apos;s 100 biggest listed companies, mid the next 150, and small all the rest. Smaller
            companies usually rise and fall more.
          </p>
        </>
      )}
      <p className="mt-4 text-xs text-slate-500">
        The % is the part of the fund&apos;s money in each one.
        {offsetsItsShares(portfolio) && " This fund also uses contracts that cancel out part of its shares' ups and downs."}
      </p>
    </SimpleCard>
  );
}
