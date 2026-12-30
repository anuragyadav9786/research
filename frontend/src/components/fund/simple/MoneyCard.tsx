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

// The card is bright blue in every theme, so its colours are written out
// rather than taken from the remapped palette.
const PILL_GROUP = "inline-flex flex-wrap gap-1 rounded-full bg-[#ffffff]/10 p-1";

function pillClass(selected: boolean): string {
  return `min-h-11 rounded-full px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-panel-gain disabled:opacity-40 ${
    selected ? "bg-[#ffffff] text-panel" : "text-[#ffffff]"
  }`;
}

export function MoneyCard({
  once,
  monthly,
}: {
  once: InvestmentValueResponse;
  monthly: InvestmentValueResponse;
}) {
  const available = PERIODS.filter(([key]) => once.windows[key].available);
  const [isMonthly, setIsMonthly] = useState(false);
  const [period, setPeriod] = useState<Period>(available.at(-1)?.[0] ?? "1y");

  const result = (isMonthly ? monthly : once).windows[period];
  const putIn = isMonthly ? result.sip_invested : result.lumpsum_invested;
  const value = result.total_value;
  const gain = value !== null && putIn !== null ? value - putIn : null;

  return (
    <section className="rounded-[28px] bg-panel-wash p-6 sm:p-8 text-[#ffffff] space-y-4">
      <h2 className="text-lg font-semibold">What would your money have become?</h2>

      {available.length === 0 ? (
        <p className="text-panel-soft">We do not have a full year of history for this fund yet.</p>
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
                  disabled={!once.windows[key].available}
                  onClick={() => setPeriod(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {value === null || putIn === null || gain === null ? (
            <p className="text-panel-soft">We cannot work this out for this period.</p>
          ) : (
            <div aria-live="polite" className="space-y-4">
              <div className="text-5xl sm:text-6xl font-bold tracking-tight">{formatRupees(value)}</div>
              {/* Gain: your money plus growth. Loss: what is left plus what was lost. */}
              <div className="flex h-4 gap-0.5 overflow-hidden rounded-full" aria-hidden>
                <div className="bg-panel-soft" style={{ width: `${(Math.min(value, putIn) / Math.max(value, putIn)) * 100}%` }} />
                <div className={`flex-1 ${gain >= 0 ? "bg-panel-gain" : "bg-panel-loss"}`} />
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                <span>
                  You put in <b>{formatRupees(putIn)}</b>
                </span>
                <span>
                  {gain >= 0 ? "It grew by" : "It fell by"} <b>{formatRupees(Math.abs(gain))}</b>
                </span>
              </div>
            </div>
          )}
        </>
      )}

      <p className="text-xs text-panel-soft">
        {once.as_of_date && <>Up to {formatDate(once.as_of_date)}. </>}
        Returns are for the Direct plan. Past returns do not tell you future returns.
      </p>
    </section>
  );
}
