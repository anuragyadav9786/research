"use client";

import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { formatDate, formatMonthYear, formatRupees } from "@/lib/format";
import { roundingStep, roundTo } from "@/lib/pastFalls";
import type { CASPastFall } from "@/types/cas";

const TICK = { fill: "var(--chart-muted)", fontSize: 12 };

function axisRupees(value: number): string {
  if (value >= 1e7) return `₹${Number((value / 1e7).toFixed(2))}Cr`;
  if (value >= 1e5) return `₹${Number((value / 1e5).toFixed(2))}L`;
  return value >= 1000 ? `₹${Number((value / 1000).toFixed(1))}K` : `₹${Math.round(value)}`;
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: { time: number; value: number } }[] }) {
  if (!active || !payload?.length) return null;
  const { time, value } = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-700 bg-[var(--surface-1)] px-3 py-2 text-xs">
      <p className="font-semibold">{formatRupees(roundTo(value, roundingStep(value)))}</p>
      <p className="text-slate-500">{formatDate(new Date(time).toISOString())}</p>
    </div>
  );
}

export function PastFallChart({ fall }: { fall: CASPastFall }) {
  const data = fall.points.map((p) => ({ time: Date.parse(p.date), value: p.value }));
  const [first, last] = [data[0].time, data[data.length - 1].time];
  const lowTime = Date.parse(fall.low_date);
  // Labels sit on whichever side of their dot has room.
  const lowOnLeft = lowTime < (first + last) / 2;
  const dot = { r: 6, stroke: "var(--surface-1)", strokeWidth: 2 };
  const label = { fill: "var(--foreground)", fontSize: 13, fontWeight: 600 };

  return (
    <div className="mt-4 h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 28, right: 12, left: 0, bottom: 12 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis
            dataKey="time"
            type="number"
            domain={[first, last]}
            tickFormatter={(t: number) => formatMonthYear(new Date(t).toISOString())}
            tick={TICK}
            axisLine={false}
            tickLine={false}
            minTickGap={40}
          />
          <YAxis
            tickFormatter={axisRupees}
            tick={TICK}
            width={56}
            axisLine={false}
            tickLine={false}
            tickCount={4}
            domain={["auto", "auto"]}
          />
          <Tooltip content={<ChartTooltip />} />
          <ReferenceLine y={fall.value_before} stroke="var(--chart-muted)" strokeDasharray="4 4" />
          <Line dataKey="value" stroke="var(--chart-fund)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
          <ReferenceDot
            x={lowTime}
            y={fall.value_low}
            {...dot}
            fill="var(--fall)"
            label={{ ...label, value: `Lowest: ${formatDate(fall.low_date)}`, position: lowOnLeft ? "right" : "left", offset: 10 }}
          />
          {fall.recovered_on && (
            <ReferenceDot
              x={Date.parse(fall.recovered_on)}
              y={fall.points.find((p) => p.date === fall.recovered_on)?.value ?? fall.value_before}
              {...dot}
              fill="var(--gain)"
              label={{ ...label, value: `Back: ${formatDate(fall.recovered_on)}`, position: "insideBottomRight", offset: 14 }}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
