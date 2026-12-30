"use client";

import { useState } from "react";

import { formatDate, formatRupees } from "@/lib/format";
import type { InvestmentValueResponse } from "@/types/fund";

const PERIODS = [
  ["1y", "1 year"],
  ["3y", "3 years"],
  ["5y", "5 years"],
] as const;

type Period = (typeof PERIODS)[number][0];

export interface MoneySide {
  name: string;
  once: InvestmentValueResponse;
  monthly: InvestmentValueResponse;
}

const PILL_GROUP = "inline-flex flex-wrap gap-1 rounded-full bg-[#ffffff]/10 p-1";

function pillClass(selected: boolean): string {
  return `min-h-11 rounded-full px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-panel-gain disabled:opacity-40 ${
    selected ? "bg-[#ffffff] text-panel" : "text-[#ffffff]"
  }`;
}

/** One per fund, up to MAX_COMPARED; each clear against the dark card. */
const BAR_COLOURS = ["bg-panel-gain", "bg-panel-soft", "bg-panel-loss", "bg-[#7af0c8]"];

/** The same investment in every fund over the same length of time. Only
 * periods that all of them have history for can be chosen. */
export function MoneyCompare({ sides }: { sides: MoneySide[] }) {
  const shared = PERIODS.filter(([key]) => sides.every((s) => s.once.windows[key].available));
  const [isMonthly, setIsMonthly] = useState(false);
  const [period, setPeriod] = useState<Period>(shared.at(-1)?.[0] ?? "1y");

  // Says who switched a longer period off, which is not obvious among several.
  const nextPeriod = PERIODS[shared.length];
  const tooNew = nextPeriod ? sides.filter((s) => !s.once.windows[nextPeriod[0]].available).map((s) => s.name) : [];

  const tooNewText =
    nextPeriod &&
    tooNew.length > 0 &&
    `We do not have ${nextPeriod[1]} of history for ${tooNew.length === sides.length ? "any of these funds" : tooNew.join(" or ")}`;

  const results = sides.map((side) => {
    const window = (isMonthly ? side.monthly : side.once).windows[period];
    return {
      name: side.name,
      value: window.total_value,
      putIn: isMonthly ? window.sip_invested : window.lumpsum_invested,
      asOf: side.once.as_of_date,
    };
  });
  const largest = Math.max(1, ...results.map((r) => r.value ?? 0));

  return (
    <section className="space-y-4 rounded-[28px] bg-panel-wash p-6 text-[#ffffff] sm:p-8">
      <h2 className="text-lg font-semibold">What would your money have become?</h2>
      {shared.length === 0 ? (
        <p className="text-panel-soft">{tooNewText}, so we cannot compare them.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2.5">
            <div className={PILL_GROUP} role="group" aria-label="How you invest">
              <button type="button" className={pillClass(!isMonthly)} aria-pressed={!isMonthly} onClick={() => setIsMonthly(false)}>
                ₹10,000 once
              </button>
              <button type="button" className={pillClass(isMonthly)} aria-pressed={isMonthly} onClick={() => setIsMonthly(true)}>
                ₹1,000 a month
              </button>
            </div>
            <div className={PILL_GROUP} role="group" aria-label="For how long">
              {PERIODS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={pillClass(period === key)}
                  aria-pressed={period === key}
                  disabled={!shared.some(([k]) => k === key)}
                  onClick={() => setPeriod(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {results[0].putIn !== null && (
            <p className="text-sm text-panel-soft">
              In each fund you put in <b className="text-[#ffffff]">{formatRupees(results[0].putIn)}</b>.
            </p>
          )}
          {tooNewText && <p className="text-sm text-panel-soft">{tooNewText}.</p>}
          <div className="space-y-4" aria-live="polite">
            {results.map((r, i) => (
              <div key={i}>
                <div className="text-sm">{r.name}</div>
                <div className="text-4xl font-bold tracking-tight">{r.value === null ? "—" : formatRupees(r.value)}</div>
                <div
                  aria-hidden
                  className={`mt-1 h-3 rounded-full ${BAR_COLOURS[i]}`}
                  style={{ width: `${((r.value ?? 0) / largest) * 100}%` }}
                />
              </div>
            ))}
          </div>
        </>
      )}
      <p className="text-xs text-panel-soft">
        {results[0].asOf && <>Up to {formatDate(results[0].asOf)}. </>}
        Returns are for the Direct plan. Past returns do not tell you future returns.
      </p>
    </section>
  );
}
