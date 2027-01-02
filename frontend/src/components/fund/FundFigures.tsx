import { EXAMPLE_AMOUNT } from "@/lib/constants";
import { feeParts } from "@/lib/fees";
import { formatRupees } from "@/lib/format";

function yearly(pct: number): string {
  // Rounded first, so a tiny fall does not read "-0.0%".
  const rounded = Math.round(pct * 10) / 10 || 0;
  return `${rounded.toFixed(1)}% a year`;
}

/** A fund's growth and yearly cost on its card in the list. Whatever we do not have is
 * left out. */
export function FundFigures(figures: { growth: number | null; fee: number | null; ownFee?: number | null }) {
  // An answer kept from before these figures existed has neither.
  const growth = figures.growth ?? null;
  const fee = figures.fee ?? null;
  if (growth === null && fee === null) return null;
  const parts = fee !== null && figures.ownFee != null ? feeParts(fee, figures.ownFee, EXAMPLE_AMOUNT) : null;
  return (
    <span className="mt-3 flex flex-wrap gap-x-8 gap-y-2 border-t border-slate-800 pt-3 text-sm text-slate-400">
      {growth !== null && (
        <span>
          <b className={`block text-lg leading-6 ${growth < 0 ? "text-rose-400" : "text-emerald-400"}`}>{yearly(growth)}</b>
          Growth, last 3 years
        </span>
      )}
      {fee !== null && (
        <span>
          <b className="block text-lg leading-6 text-slate-100">{formatRupees((EXAMPLE_AMOUNT * fee) / 100)}</b>
          Yearly cost on {formatRupees(EXAMPLE_AMOUNT)}
          {parts && (
            <span className="block">
              {formatRupees(parts.own)} fund&rsquo;s fee + {formatRupees(parts.trading)} trading and taxes
            </span>
          )}
        </span>
      )}
    </span>
  );
}
