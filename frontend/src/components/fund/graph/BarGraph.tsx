"use client";

import { useEffect, useState } from "react";

import { AXIS_TEXT, FOOT, PLOT_FOCUS, PLOT_HEIGHT, useWidth } from "./useWidth";
import { aboveBenchmark, axisTicks, changeColour, footLabel, formatChange, monthName, monthStep, type FundMonth } from "@/lib/fundGraph";

const TOP = 10;
const MIN_STEP = 4;

/** A bar with a rounded end, standing on (or hanging from) the zero line. */
function barPath(x: number, zero: number, width: number, end: number): string {
  const height = Math.max(1, Math.abs(end - zero));
  const down = end > zero ? 1 : -1;
  const r = Math.min(width / 3, 4, height);
  return `M${x} ${zero}v${down * (height - r)}q0 ${down * r} ${r} ${down * r}h${width - 2 * r}q${r} 0 ${r} ${-down * r}v${-down * (height - r)}z`;
}

/** One bar for each month. With `benchmark`, the bars show how far the fund
 * was above or below it. `what` names the bars for screen readers, and
 * `detail` is shown under the graph for the month that is picked. */
export function BarGraph({
  months,
  benchmark,
  what = "the fund",
  detail,
}: {
  months: FundMonth[];
  benchmark: string | null;
  what?: string;
  detail?: (at: number) => React.ReactNode;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<number | null>(null);

  const values = months.map(benchmark ? aboveBenchmark : (month) => month.fund);
  // Fewer months may be shown than when one was picked.
  const at = Math.min(picked ?? months.length - 1, months.length - 1);

  const step = Math.max(MIN_STEP, width / months.length);
  const plotWidth = step * months.length;
  const space = step > 10 ? 4 : step > 5 ? 1.5 : 1;
  const barWidth = Math.min(48, step - space);
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values) || (low === 0 ? 0.01 : 0);
  const y = (value: number) => TOP + ((high - value) / (high - low)) * (PLOT_HEIGHT - TOP - FOOT);
  const named = monthStep(step);

  // A long history is wider than a phone: open it at the latest month.
  useEffect(() => {
    if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth;
  }, [ref, plotWidth]);

  function pickAt(event: React.PointerEvent | React.MouseEvent) {
    const left = event.currentTarget.getBoundingClientRect().left;
    setPicked(Math.max(0, Math.min(months.length - 1, Math.floor((event.clientX - left) / step))));
  }

  function pickWithKeys(event: React.KeyboardEvent) {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(months.length - 1, at + move));
    setPicked(next);
    const view = ref.current;
    if (view && (next * step < view.scrollLeft || (next + 1) * step > view.scrollLeft + view.clientWidth)) {
      view.scrollLeft = next * step - view.clientWidth / 2;
    }
  }

  return (
    <>
      <p aria-live="polite" className="mb-1 mt-5 flex min-h-11 flex-wrap items-baseline gap-x-3">
        <b className={`text-3xl tabular-nums tracking-tight ${changeColour(values[at])}`}>{formatChange(values[at])}</b>
        <span>{monthName(months[at].key)}</span>
        {benchmark && (
          <span className="text-sm text-slate-400">
            Fund {formatChange(months[at].fund)}, {benchmark} {formatChange(months[at].benchmark ?? 0)}
          </span>
        )}
      </p>
      <div className="mt-3.5 grid grid-cols-[48px_minmax(0,1fr)]" style={{ height: PLOT_HEIGHT }}>
        <svg aria-hidden="true" width="48" height={PLOT_HEIGHT}>
          {axisTicks(low, high).map((tick) => (
            <text key={tick} x="40" y={y(tick) + 4} textAnchor="end" className={AXIS_TEXT}>
              {tick < 0 && "−"}
              {Number(Math.abs(tick * 100).toFixed(4))}%
            </text>
          ))}
        </svg>
        <div ref={ref} className="overflow-x-auto overflow-y-hidden [scrollbar-width:thin]">
          {width > 0 && (
            <svg
              role="img"
              tabIndex={0}
              aria-label={`Bar chart of how ${benchmark ? `far ${what} was above or below its benchmark` : `much ${what} rose or fell`} in each month. Use the left and right arrow keys to read each month.`}
              width={plotWidth}
              height={PLOT_HEIGHT}
              className={PLOT_FOCUS}
              onClick={pickAt}
              onPointerMove={(event) => event.pointerType === "mouse" && pickAt(event)}
              onPointerLeave={(event) => event.pointerType === "mouse" && setPicked(null)}
              onKeyDown={pickWithKeys}
            >
              <path d={`M0 ${y(0)}H${plotWidth}`} className="stroke-slate-600" />
              {months.map(({ key }, i) => (
                <g key={key}>
                  <path
                    d={barPath(i * step + (step - barWidth) / 2, y(0), barWidth, y(values[i]))}
                    className={values[i] < 0 ? "fill-[var(--fall)]" : "fill-[var(--gain)]"}
                    opacity={picked === null || picked === i ? 1 : 0.3}
                  />
                  {key % named === 0 && i * step + (named < 12 ? 50 : 34) <= plotWidth && (
                    <text x={i * step + space / 2} y={PLOT_HEIGHT - 6} className={AXIS_TEXT}>
                      {footLabel(key, named)}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          )}
        </div>
      </div>
      {detail?.(at)}
    </>
  );
}
