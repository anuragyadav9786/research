"use client";

import { useMemo, useState } from "react";

import { axisMoney } from "@/components/fund/graph/SipGraph";
import { AXIS_TEXT, FOOT, PLOT_FOCUS, useWidth } from "@/components/fund/graph/useWidth";
import { axisTicks, footLabel, monthStep } from "@/lib/fundGraph";
import { growth, monthName, putIn } from "@/lib/fundMix";
import { CARD, money, type ReadyMix } from "./MixResult";

const HEIGHT = 280;
const TOP = 12;
const RIGHT = 8;
/** fundMix counts months from January 2013, and fundGraph from year 0. */
const JAN_2013 = 2013 * 12;

function Key({ colour, dashed, name, value }: { colour: string; dashed?: boolean; name: string; value: number }) {
  return (
    <span className="flex items-baseline gap-2">
      <i
        aria-hidden="true"
        className={`w-5 flex-none -translate-y-1 border-t-[3px] ${dashed ? "border-dashed" : ""}`}
        style={{ borderColor: colour }}
      />
      <span>
        {name} <b className="tabular-nums">{money(value)}</b>
      </span>
    </span>
  );
}

/** What the money was worth month by month, against the Nifty 500 and the
 * money put in. */
export function GrowthGraph({ mix: { mix, index, plan, end, years } }: { mix: ReadyMix }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<number | null>(null);
  const months = years * 12;
  const start = end - months;

  const { worth, market, paid, high } = useMemo(() => {
    const worth = growth(mix, plan, start, months);
    const market = index && growth([{ series: index, share: 100 }], plan, start, months);
    const paid = worth.map((_, k) => putIn(plan, k));
    return { worth, market, paid, high: Math.max(...worth, ...(market ?? []), ...paid) * 1.04 };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- plan is rebuilt on every render
  }, [mix, index, plan.way, plan.amount, start, months]);

  const at = Math.min(picked ?? months, months);
  const x = (k: number) => (k / months) * (width - RIGHT);
  const y = (value: number) => TOP + ((high - value) / high) * (HEIGHT - TOP - FOOT);
  const line = (values: number[]) => `M${values.map((value, k) => `${x(k).toFixed(1)},${y(value).toFixed(1)}`).join("L")}`;
  const named = monthStep(width / months);
  const move = (k: number) => setPicked(Math.max(0, Math.min(months, k)));

  function pickAt(event: React.PointerEvent | React.MouseEvent) {
    const left = event.currentTarget.getBoundingClientRect().left;
    move(Math.round(((event.clientX - left) / (width - RIGHT)) * months));
  }

  function pickWithKeys(event: React.KeyboardEvent) {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    move(at + by);
  }

  return (
    <section className={CARD}>
      <h2 className="text-lg font-bold">How it grew</h2>
      <p className="text-sm text-slate-400">{monthName(start + at)}. Tap or point at the graph for another month.</p>
      <p aria-live="polite" className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <Key colour="var(--chart-fund)" name="Your portfolio" value={worth[at]} />
        {market && <Key colour="var(--color-amber-600)" name="Nifty 500" value={market[at]} />}
        <Key colour="var(--chart-muted)" dashed name="Money put in" value={paid[at]} />
      </p>
      <div className="mt-3 grid grid-cols-[62px_minmax(0,1fr)]" style={{ height: HEIGHT }}>
        <svg aria-hidden="true" width="62" height={HEIGHT}>
          {axisTicks(0, high).map((tick) => (
            <text key={tick} x="54" y={y(tick) + 4} textAnchor="end" className={AXIS_TEXT}>
              {axisMoney(tick)}
            </text>
          ))}
        </svg>
        <div ref={ref} className="overflow-hidden">
          {width > 0 && (
            <svg
              role="img"
              tabIndex={0}
              aria-label="Line chart of what your portfolio was worth each month, against the Nifty 500 and the money put in. Use the left and right arrow keys to read it."
              width={width}
              height={HEIGHT}
              className={`${PLOT_FOCUS} touch-pan-y`}
              onClick={pickAt}
              onPointerMove={pickAt}
              onPointerLeave={(event) => event.pointerType === "mouse" && setPicked(null)}
              onKeyDown={pickWithKeys}
            >
              {axisTicks(0, high).map((tick) => (
                <path key={tick} d={`M0 ${y(tick)}H${width}`} stroke="var(--chart-grid)" />
              ))}
              {worth.map((_, k) => {
                const key = JAN_2013 + start + k;
                return key % named === 0 && x(k) + (named < 12 ? 50 : 34) <= width ? (
                  <text key={key} x={x(k)} y={HEIGHT - 6} className={AXIS_TEXT}>
                    {footLabel(key, named)}
                  </text>
                ) : null;
              })}
              <path d={line(paid)} fill="none" stroke="var(--chart-muted)" strokeWidth="2" strokeDasharray="5 4" />
              {market && <path d={line(market)} fill="none" stroke="var(--color-amber-600)" strokeWidth="2" strokeLinejoin="round" />}
              <path d={line(worth)} fill="none" stroke="var(--chart-fund)" strokeWidth="3" strokeLinejoin="round" />
              {at < months && <path d={`M${x(at)} 8V${HEIGHT - FOOT}`} className="stroke-slate-700" />}
              {market && <circle cx={x(at)} cy={y(market[at])} r="4" fill="var(--color-amber-600)" stroke="var(--surface-1)" strokeWidth="2" />}
              <circle cx={x(at)} cy={y(worth[at])} r="5" fill="var(--chart-fund)" stroke="var(--surface-1)" strokeWidth="2" />
            </svg>
          )}
        </div>
      </div>
    </section>
  );
}
