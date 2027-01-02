"use client";

import { useMemo, useState } from "react";

import { AXIS_TEXT, FOOT, PLOT_FOCUS, PLOT_HEIGHT, useWidth } from "./useWidth";
import { axisTicks, dayName, dayOfMonthStart, footLabel, formatMoney, MONTH_NAMES, monthStep, type FundMonth, type SipPoint } from "@/lib/fundGraph";

const TOP = 12;
const RIGHT = 8;
/** Trading days an arrow key moves: about two weeks. */
const KEY_MOVE = 10;

export function axisMoney(value: number): string {
  if (value >= 1e7) return `₹${Number((value / 1e7).toFixed(2))} Cr`;
  if (value >= 1e5) return `₹${Number((value / 1e5).toFixed(2))} L`;
  return value === 0 ? "0" : `₹${value.toLocaleString("en-IN")}`;
}

/** What an SIP was worth each day, against the money put in. */
export function SipGraph({ points, months }: { points: SipPoint[]; months: FundMonth[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<number | null>(null);

  const end = points.length - 1;
  const at = Math.min(picked ?? end, end);
  const point = points[at];

  const firstDay = points[0].day;
  const days = points[end].day - firstDay || 1;
  const high = useMemo(() => Math.max(...points.map(({ worth, paid }) => Math.max(worth, paid))) * 1.04, [points]);
  const x = (day: number) => ((day - firstDay) / days) * (width - RIGHT);
  const y = (value: number) => TOP + ((high - value) / high) * (PLOT_HEIGHT - TOP - FOOT);
  const named = monthStep(width / months.length);

  const lines = useMemo(() => {
    const px = (day: number) => (((day - firstDay) / days) * (width - RIGHT)).toFixed(1);
    const py = (value: number) => (TOP + ((high - value) / high) * (PLOT_HEIGHT - TOP - FOOT)).toFixed(1);
    const paid = points
      .filter((p, i) => i > 0 && p.paid !== points[i - 1].paid)
      .map((p) => `H${px(p.day)}V${py(p.paid)}`)
      .join("");
    return {
      worth: `M${points.map((p) => `${px(p.day)},${py(p.worth)}`).join("L")}`,
      paid: `M${px(firstDay)},${py(points[0].paid)}${paid}H${px(points[points.length - 1].day)}`,
    };
  }, [points, firstDay, days, high, width]);

  function pickAt(event: React.PointerEvent | React.MouseEvent) {
    const left = event.currentTarget.getBoundingClientRect().left;
    const day = firstDay + ((event.clientX - left) / (width - RIGHT)) * days;
    const found = points.findIndex((p) => p.day >= day);
    setPicked(found < 0 ? end : found);
  }

  function pickWithKeys(event: React.KeyboardEvent) {
    const move = { ArrowLeft: -KEY_MOVE, ArrowRight: KEY_MOVE }[event.key];
    if (!move) return;
    event.preventDefault();
    setPicked(Math.max(0, Math.min(end, at + move)));
  }

  return (
    <>
      <p aria-live="polite" className="mb-1 mt-5 flex min-h-11 flex-wrap items-baseline gap-x-3">
        <b className="text-3xl tabular-nums tracking-tight">{formatMoney(point.worth)}</b>
        <span>{dayName(point.day, MONTH_NAMES)}</span>
        {at < end && <span className="text-slate-400">You had put in {formatMoney(point.paid)}</span>}
      </p>
      <p className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <span>
          <i className="mr-2 inline-block w-5 border-t-[3px] border-[var(--chart-fund)] align-middle" />
          What it was worth
        </span>
        <span>
          <i className="mr-2 inline-block w-5 border-t-[3px] border-dashed border-[var(--chart-muted)] align-middle" />
          What you put in
        </span>
      </p>
      <div className="mt-3.5 grid grid-cols-[62px_minmax(0,1fr)]" style={{ height: PLOT_HEIGHT }}>
        <svg aria-hidden="true" width="62" height={PLOT_HEIGHT}>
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
              aria-label="Line chart of what the SIP was worth each day, against the total put in. Use the left and right arrow keys to read it."
              width={width}
              height={PLOT_HEIGHT}
              className={`${PLOT_FOCUS} touch-pan-y`}
              onClick={pickAt}
              onPointerMove={pickAt}
              onPointerLeave={(event) => event.pointerType === "mouse" && setPicked(null)}
              onKeyDown={pickWithKeys}
            >
              <path d={`M0 ${y(0)}H${width}`} className="stroke-slate-600" />
              {months.map(({ key }) => {
                const left = x(dayOfMonthStart(key));
                return key % named === 0 && left >= 0 && left + (named < 12 ? 50 : 34) <= width ? (
                  <text key={key} x={left} y={PLOT_HEIGHT - 6} className={AXIS_TEXT}>
                    {footLabel(key, named)}
                  </text>
                ) : null;
              })}
              <path d={lines.paid} fill="none" stroke="var(--chart-muted)" strokeWidth="2" strokeDasharray="5 4" />
              <path d={lines.worth} fill="none" stroke="var(--chart-fund)" strokeWidth="2.5" strokeLinejoin="round" />
              {at < end && (
                <>
                  <path d={`M${x(point.day)} 8V${PLOT_HEIGHT - FOOT}`} className="stroke-slate-700" />
                  <circle cx={x(point.day)} cy={y(point.paid)} r="4" fill="var(--chart-muted)" stroke="var(--surface-1)" strokeWidth="2" />
                </>
              )}
              <circle cx={x(point.day)} cy={y(point.worth)} r="5" fill="var(--chart-fund)" stroke="var(--surface-1)" strokeWidth="2" />
            </svg>
          )}
        </div>
      </div>
    </>
  );
}
