import { formatDate, formatNav, formatPct } from "@/lib/format";
import type { DrawdownResponse, FundFees, ReturnsResponse } from "@/types/fund";

/** The figures people look for first, above everything else on the detailed
 * fund page. The card is dark in every theme, so its colours are written out. */
export function KeyFigures({
  returns,
  drawdown,
  fees,
  nav,
  navDate,
}: {
  returns: ReturnsResponse | null;
  drawdown: DrawdownResponse | null;
  fees: FundFees | null;
  nav: number | null;
  navDate: string | null;
}) {
  const growth = (key: "1y" | "3y" | "5y") => {
    const pct = returns?.windows[key]?.available ? returns.windows[key].cagr_pct : null;
    return pct === null ? null : formatPct(pct, 1);
  };
  const fall = drawdown?.available ? drawdown.max_drawdown_pct : null;
  const figures: [string, string | null][] = [
    ["1 year", growth("1y")],
    ["3 years, a year", growth("3y")],
    ["5 years, a year", growth("5y")],
    ["Biggest fall", fall === null ? null : formatPct(fall, 1)],
    ["Yearly fee", fees && `${fees.direct.total.toFixed(2)}%`],
    ["NAV", nav === null ? null : formatNav(nav)],
  ];
  if (figures.every(([, value]) => value === null)) return null;

  return (
    <section aria-label="Key figures" className="rounded-[24px] bg-panel-wash p-5 text-[#ffffff] sm:p-6">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-panel-soft">{label}</dt>
            <dd className={value ? "text-2xl font-bold tabular-nums tracking-tight" : "pt-1 text-panel-soft"}>
              {value ?? "Not available"}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm text-panel-soft">
        Figures are for the Direct plan{navDate && <>, up to {formatDate(navDate)}</>}. Past returns do not tell you future returns.
      </p>
    </section>
  );
}
