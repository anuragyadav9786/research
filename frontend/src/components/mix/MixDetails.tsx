"use client";

import { useMemo, useState, type ReactNode } from "react";
import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";

import { formatDate } from "@/lib/format";
import { everyStart, listed, lookInside, missesFallOf2020, monthName, monthsText, ride, type Ride, type Slice } from "@/lib/fundMix";
import { CARD, money, percent, yearsText, type ReadyMix } from "./MixResult";

const TICK = { fill: "var(--chart-muted)", fontSize: 12 };
// Fixed, so a size keeps its colour when another one is missing.
const SIZE_COLOURS: Record<string, string> = {
  "Large companies": "bg-indigo-500",
  "Mid-sized": "bg-indigo-800",
  Small: "bg-amber-500",
  "Everything else": "bg-slate-700",
};

function StartMonths({ mix: { mix, index, from, end, plan, years } }: { mix: ReadyMix }) {
  const months = years * 12;
  const [picked, setPicked] = useState<number | null>(null);
  const rows = useMemo(() => {
    const mine = everyStart(mix, plan, from, end, months);
    const market = index ? everyStart([{ series: index, share: 100 }], plan, from, end, months) : [];
    return mine.map((r, i) => ({ ...r, market: market[i] as (typeof market)[number] | undefined, marketYearly: market[i]?.yearly }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- plan is rebuilt on every render
  }, [mix, index, plan.way, plan.amount, from, end, months]);
  const at = Math.min(Math.max((picked ?? from) - from, 0), rows.length - 1);
  const row = rows[at];

  return (
    <section className={CARD}>
      <h2 className="text-lg font-bold">Every start month</h2>
      <p className="text-sm text-slate-400">Yearly return over {yearsText(years)}, by the month you started</p>
      <p className="mt-3 flex flex-wrap gap-x-5 text-sm">
        <span className="flex items-center gap-2">
          <i aria-hidden="true" className="h-[3px] w-5 bg-[var(--chart-fund)]" /> Your mix
        </span>
        {index && (
          <span className="flex items-center gap-2">
            <i aria-hidden="true" className="h-0.5 w-5 bg-amber-600" /> Nifty 500
          </span>
        )}
      </p>
      <div className="mt-2 h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={rows}
            margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
            onMouseMove={(e) => {
              if (e.activeLabel !== undefined) setPicked(Number(e.activeLabel));
            }}
          >
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="start"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickFormatter={monthName}
              tick={TICK}
              axisLine={false}
              tickLine={false}
              minTickGap={40}
            />
            <YAxis tickFormatter={(v: number) => `${v}%`.replace("-", "−")} tick={TICK} width={48} axisLine={false} tickLine={false} />
            <ReferenceLine y={0} stroke="var(--chart-muted)" />
            <ReferenceLine x={row.start} stroke="var(--foreground)" />
            <Line dataKey="marketYearly" stroke="var(--color-amber-600)" strokeWidth={2} dot={false} activeDot={false} isAnimationActive={false} />
            <Line dataKey="yearly" stroke="var(--chart-fund)" strokeWidth={3} dot={false} activeDot={false} isAnimationActive={false} />
            <ReferenceDot x={row.start} y={row.yearly} r={6} fill="var(--chart-fund)" stroke="var(--surface-1)" strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <label className="mt-3 block font-semibold">
        Started in {monthName(row.start)}, ended in {monthName(row.start + months)}
        <input
          type="range"
          min={0}
          max={rows.length - 1}
          value={at}
          aria-valuetext={monthName(row.start)}
          onChange={(e) => setPicked(from + Number(e.target.value))}
          className="h-11 w-full cursor-pointer accent-indigo-500"
        />
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <Picked label="Your mix" value={row.value} yearly={row.yearly} />
        {row.market && <Picked label="Nifty 500" value={row.market.value} yearly={row.market.yearly} />}
      </div>
      <details className="mt-4">
        <summary className="cursor-pointer font-semibold text-indigo-500">See every start month as a table</summary>
        <div className="mt-2 max-h-80 overflow-y-auto">
          <table className="w-full text-right text-sm tabular-nums">
            <thead className="sticky top-0 bg-[var(--surface-1)] text-slate-400">
              <tr>
                <th className="py-2 text-left font-medium">Start</th>
                <th className="font-medium">Your mix</th>
                {index && <th className="font-medium">Nifty 500</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.start} className="border-t border-slate-800">
                  <td className="py-1.5 text-left">{monthName(r.start)}</td>
                  <td>{percent(r.yearly)}</td>
                  {r.market && <td>{percent(r.market.yearly)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function Picked({ label, value, yearly }: { label: string; value: number; yearly: number }) {
  return (
    <p className="flex items-baseline justify-between gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm">
      {label}
      <span className="text-right">
        <b className="block text-lg">{money(value)}</b>
        {percent(yearly)} a year
      </span>
    </p>
  );
}

function RiskTable({ mix: { mix, index, from, end } }: { mix: ReadyMix }) {
  const rides = useMemo(
    () => [ride(mix, from, end), ...(index ? [ride([{ series: index, share: 100 }], from, end)] : [])],
    [mix, index, from, end],
  );
  const mine = rides[0];
  const rows: [string, string | null, (r: Ride) => ReactNode][] = [
    [
      "Biggest fall",
      mine.fallPct < 0 ? `${monthName(mine.fallFrom)} to ${monthName(mine.fallTo)}` : null,
      (r) => percent(r.fallPct),
    ],
    ["Time to climb back", "from the lowest point", (r) => (r.monthsBack === null ? (r.fallPct < 0 ? "not yet" : "no fall") : monthsText(r.monthsBack))],
    ["Worst calendar year", null, (r) => (r.worstYear ? `${percent(r.worstYear.pct)} (${r.worstYear.year})` : "too new")],
    ["Months that lost money", null, (r) => `${Math.round(r.losingMonthsPct)}%`],
    ["Yearly swing", "higher means bumpier", (r) => (r.swingPct === null ? "too new" : `${r.swingPct.toFixed(1)}%`)],
  ];
  return (
    <section className={CARD}>
      <h2 className="text-lg font-bold">Risk in detail</h2>
      <p className="text-sm text-slate-400">
        One-time money, left alone from {monthName(from)} to {monthName(end)}.
      </p>
      <table className="mt-3 w-full text-sm">
        <thead className="text-slate-400">
          <tr>
            <td />
            <th className="py-2 text-right font-medium">Your mix</th>
            {index && <th className="py-2 pl-3 text-right font-medium">Nifty 500</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, note, show]) => (
            <tr key={label} className="border-t border-slate-800">
              <th scope="row" className="py-3 text-left font-normal">
                {label}
                {note && <span className="block text-xs text-slate-500">{note}</span>}
              </th>
              {rides.map((r, i) => (
                <td key={i} className={`py-3 pl-3 text-right tabular-nums ${i === 0 ? "font-bold" : ""}`}>
                  {show(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {missesFallOf2020(from) && (
        <p className="mt-3 rounded-xl bg-amber-950 px-4 py-3 text-sm">
          We have no prices for this mix before {monthName(from)}, so the test misses the big fall of early 2020. It may
          look calmer than it is.
        </p>
      )}
    </section>
  );
}

function Bars({ title, slices, most }: { title: string; slices: Slice[]; most: number }) {
  return (
    <>
      <h3 className="mb-2 mt-5 font-semibold">{title}</h3>
      <ul className="space-y-2 text-sm">
        {slices.map((slice) => (
          <li key={slice.name} className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)_3.5rem] items-center gap-3">
            <span>{slice.name}</span>
            <span aria-hidden="true" className="h-2.5">
              <i className="block h-full rounded-full bg-indigo-500" style={{ width: `${(slice.pct / most) * 100}%` }} />
            </span>
            <b className="text-right tabular-nums">{slice.pct.toFixed(1)}%</b>
          </li>
        ))}
      </ul>
    </>
  );
}

function Inside({ mix: { mix } }: { mix: ReadyMix }) {
  const inside = useMemo(() => lookInside(mix), [mix]);
  const known = mix.filter(({ fund }) => fund.holdings.length > 0 && !fund.holds_funds);
  const unknown = mix.filter((part) => !known.includes(part)).map(({ fund }) => fund.name);
  const dates = known.map(({ fund }) => fund.holdings_date ?? "").sort();
  const most = Math.max(inside.companies[0]?.pct ?? 0, inside.industries[0]?.pct ?? 0);
  return (
    <section className={CARD}>
      <h2 className="text-lg font-bold">What the mix holds</h2>
      {known.length === 0 ? (
        <p className="text-sm text-slate-400">We do not know which companies {listed(unknown)} hold.</p>
      ) : (
        <>
          <p className="text-sm text-slate-400">
            From the lists the fund houses published for {formatDate(dates[0])}
            {dates[0] !== dates[dates.length - 1] && ` to ${formatDate(dates[dates.length - 1])}`}.
            {unknown.length > 0 &&
              ` This covers ${Math.round(inside.covered)}% of your mix: we do not know which companies ${listed(unknown)} ${unknown.length > 1 ? "hold" : "holds"}.`}
          </p>
          <h3 className="mb-2 mt-5 font-semibold">Size of company</h3>
          <div aria-hidden="true" className="flex h-5 gap-0.5 overflow-hidden rounded-lg">
            {inside.sizes.map((s) => (
              <i key={s.name} className={SIZE_COLOURS[s.name]} style={{ width: `${s.pct}%` }} />
            ))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {inside.sizes.map((s) => (
              <li key={s.name} className="flex items-center gap-2">
                <i aria-hidden="true" className={`h-3 w-3 rounded ${SIZE_COLOURS[s.name]}`} />
                {s.name} {Math.round(s.pct)}%
              </li>
            ))}
          </ul>
          {inside.companies.length > 0 && (
            <Bars title={`Five biggest companies: ${Math.round(inside.topFivePct)}% of the money`} slices={inside.companies} most={most} />
          )}
          {inside.industries.length > 0 && <Bars title="Five biggest industries" slices={inside.industries} most={most} />}
        </>
      )}
    </section>
  );
}

export function MixDetails({ mix }: { mix: ReadyMix }) {
  return (
    <>
      <StartMonths mix={mix} />
      <RiskTable mix={mix} />
      <Inside mix={mix} />
    </>
  );
}
