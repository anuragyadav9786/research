"use client";

import { useState } from "react";

import { SimpleCard } from "@/components/fund/simple/SimpleCard";
import { PastFallChart } from "@/components/portfolio/PastFallChart";
import { formatDate, formatRupees } from "@/lib/format";
import { fallYears, firstToShow, roundingStep, roundTo, spokenGap } from "@/lib/pastFalls";
import type { CASPastFall } from "@/types/cas";

function FundRow({ fund }: { fund: CASPastFall["funds"][number] }) {
  const change = fund.value_low - fund.value_before;
  const pct = Math.abs(change / fund.value_before) * 100;
  const amount = formatRupees(roundTo(Math.abs(change), roundingStep(fund.value_before)));
  const fell = change < 0;
  return (
    <li>
      <div className="flex items-start justify-between gap-3 text-sm">
        <span className="font-semibold">{fund.scheme_name}</span>
        <span className={`shrink-0 font-semibold tabular-nums ${fell ? "text-[var(--fall)]" : "text-[var(--gain)]"}`}>
          {fell ? "−" : "+"}
          {amount}
        </span>
      </div>
      <div className="mt-1.5 flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        <span className="bg-indigo-500" style={{ width: `${fell ? 100 - pct : 100}%` }} />
        {fell && <span className="flex-1 bg-rose-800" />}
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {formatRupees(fund.value_before)} today, {fell ? "down" : "up"} {pct < 1 ? "less than 1" : pct.toFixed(0)}%
      </p>
    </li>
  );
}

function NotCounted({ funds }: { funds: CASPastFall["not_counted"] }) {
  if (funds.length === 0) return null;
  const one = funds.length === 1;
  return (
    <div className="mt-5 rounded-2xl bg-[var(--surface-2)] p-4 text-sm">
      <p>
        <strong>{one ? "One fund is" : `${funds.length} funds are`} not counted.</strong> We have no prices for{" "}
        {one ? "it" : "them"} from that time, often because {one ? "it" : "they"} started later.
      </p>
      <ul className="mt-2 space-y-1">
        {funds.map((f) => (
          <li key={f.isin} className="flex justify-between gap-3">
            <span>{f.scheme_name}</span>
            <span className="shrink-0 tabular-nums">{formatRupees(f.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Today's funds put through real past falls of the market, in rupees.
 * Says what happened, never what will happen or what to do. */
export function PastFallCard({ falls }: { falls: CASPastFall[] }) {
  const [chosen, setChosen] = useState(() => firstToShow(falls));
  const fall = falls[chosen];
  const step = roundingStep(fall.value_before);
  const before = roundTo(fall.value_before, step);
  const low = roundTo(fall.value_low, step);
  const lost = before - low;

  return (
    <SimpleCard title="What if the market falls?" subtitle="The funds you hold today, put through a real past fall">
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Past falls">
        {falls.map((f, i) => (
          <button
            key={f.market_start_date}
            type="button"
            aria-pressed={i === chosen}
            onClick={() => setChosen(i)}
            className={`min-h-11 rounded-2xl border px-4 text-sm font-semibold ${
              i === chosen
                ? "border-indigo-500 bg-indigo-500 text-[#ffffff]"
                : "border-slate-700 hover:border-indigo-500"
            }`}
          >
            {fallYears(f)}
          </button>
        ))}
      </div>

      <div aria-live="polite">
        {lost > 0 ? (
          <>
            <p className="mt-5 text-4xl font-bold tabular-nums text-[var(--fall)]">▼ {formatRupees(lost)}</p>
            <p className="mt-2">
              Your {formatRupees(before)} would have dropped to about <strong>{formatRupees(low)}</strong> in{" "}
              {spokenGap(fall.market_start_date, fall.low_date)}.
            </p>
            <p>
              {fall.recovered_on ? (
                <>
                  It took <strong>{spokenGap(fall.low_date, fall.recovered_on)} more</strong> to climb back.
                </>
              ) : (
                "It had not climbed back by the latest prices we have."
              )}
            </p>
            <PastFallChart fall={fall} />
          </>
        ) : (
          <p className="mt-5">
            Your {formatRupees(before)} would have <strong>hardly moved</strong> in this fall.
          </p>
        )}
      </div>

      {lost > 0 && (
      <div className="mt-5 border-t border-slate-800 pt-5">
        <h3 className="font-semibold">How each fund did</h3>
        <p className="text-sm text-slate-400">On the worst day, {formatDate(fall.low_date)}</p>
        <ul className="mt-3 space-y-4">
          {fall.funds.map((f) => (
            <FundRow key={f.isin} fund={f} />
          ))}
        </ul>
      </div>
      )}

      <NotCounted funds={fall.not_counted} />

      <p className="mt-4 text-xs text-slate-500">
        This is what happened before, not a forecast. The next fall could be smaller, bigger or longer. Research
        information, not investment advice.
      </p>
    </SimpleCard>
  );
}
