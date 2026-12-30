"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { formatPct } from "@/lib/format";
import { monthLabel, summarise, type MonthlyRow } from "@/lib/monthlyReturns";

const PERIODS = [12, 24, 36, 60] as const;

function buttonClass(selected: boolean): string {
  return `rounded-full px-3 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-40 ${
    selected ? "bg-[var(--surface-1)] font-semibold text-indigo-500 shadow-sm" : "text-slate-400"
  }`;
}

const GROUP_CLASS = "inline-flex flex-wrap gap-1 rounded-full bg-slate-800 p-1";

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: MonthlyRow }[] }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-md border border-slate-700 bg-[var(--surface-1)] px-3 py-2 text-sm">
      <div className="font-semibold">{monthLabel(row.month)}</div>
      <div>Fund: {formatPct(row.fund)}</div>
      {row.market !== null && (
        <>
          <div>Benchmark: {formatPct(row.market)}</div>
          <div>Gap: {formatPct(row.fund - row.market)}</div>
        </>
      )}
    </div>
  );
}

export function MonthlyReturnChart({
  monthly,
  rolling,
  benchmarkName,
}: {
  monthly: MonthlyRow[];
  rolling: MonthlyRow[];
  benchmarkName: string | null;
}) {
  const [isRolling, setIsRolling] = useState(false);
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(36);
  const [gapOnly, setGapOnly] = useState(false);

  const rows = (isRolling ? rolling : monthly).slice(-period);
  const stats = summarise(rows);
  const canCompare = stats.compared > 0;
  const showGap = gapOnly && canCompare;
  const data = rows.map((r) => ({ ...r, gap: r.market === null ? null : r.fund - r.market }));
  const market = benchmarkName ?? "benchmark";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <div className={GROUP_CLASS} role="group" aria-label="Kind of return">
          <button type="button" className={buttonClass(!isRolling)} aria-pressed={!isRolling} onClick={() => setIsRolling(false)}>
            Monthly
          </button>
          <button type="button" className={buttonClass(isRolling)} aria-pressed={isRolling} onClick={() => setIsRolling(true)}>
            1-year rolling
          </button>
        </div>
        <div className={GROUP_CLASS} role="group" aria-label="Period shown">
          {PERIODS.map((p) => (
            <button key={p} type="button" className={buttonClass(period === p)} aria-pressed={period === p} onClick={() => setPeriod(p)}>
              {p}M
            </button>
          ))}
        </div>
        <div className={GROUP_CLASS}>
          <button type="button" className={buttonClass(showGap)} aria-pressed={showGap} disabled={!canCompare} onClick={() => setGapOnly(!gapOnly)}>
            Difference only
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">Not enough NAV history for this view yet.</p>
      ) : (
        <>
          <p className="text-sm text-slate-400" aria-live="polite">
            {canCompare
              ? `Ahead of ${market} in ${stats.beat} of ${stats.compared} ${isRolling ? "1-year periods" : "months"}.`
              : "No benchmark figures to compare against."}
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={0}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fill: "var(--chart-muted)", fontSize: 12 }} minTickGap={24} />
                <YAxis tick={{ fill: "var(--chart-muted)", fontSize: 12 }} width={44} unit="%" />
                <ReferenceLine y={0} stroke="var(--border-hover)" />
                <Tooltip cursor={{ fill: "rgba(16, 32, 75, 0.05)" }} content={<ChartTooltip />} />
                {showGap ? (
                  <Bar dataKey="gap">
                    {data.map((r) => (
                      <Cell key={r.month} fill={(r.gap ?? 0) >= 0 ? "var(--gain)" : "var(--fall)"} />
                    ))}
                  </Bar>
                ) : (
                  <Bar dataKey="fund" fill="var(--chart-fund)" />
                )}
                {!showGap && canCompare && <Bar dataKey="market" fill="var(--border-hover)" />}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-sm text-slate-500">
            {showGap ? (
              <>Each bar is the fund&rsquo;s return minus {market}: green means ahead, orange behind.</>
            ) : (
              <>
                <span style={{ color: "var(--chart-fund)" }}>■</span> Fund
                {canCompare && (
                  <>
                    {" "}
                    &nbsp; <span style={{ color: "var(--border-hover)" }}>■</span> {market}
                  </>
                )}
              </>
            )}
          </p>
          <p className="text-sm text-slate-500">
            {isRolling ? "Each bar is the return for the 12 months ending that month." : "Each bar is one calendar month."}
          </p>
        </>
      )}
    </div>
  );
}
