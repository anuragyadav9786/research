"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { BarGraph } from "./BarGraph";
import { BenchmarkFigures, MonthlyFigures, SipFigures } from "./Figures";
import { Purchases } from "./Purchases";
import { SipGraph } from "./SipGraph";
import { benchmarkSpan, monthName, runSip, SHORT_MONTHS, yearOf, type FundGraphData, type MonthKey, type Span } from "@/lib/fundGraph";
import { MAX_SIP_DAY, ordinal, setSharedView, type GraphTab, type GraphView } from "@/lib/fundShare";

const TAB_NAMES: Record<GraphTab, string> = {
  monthly: "Monthly performance",
  benchmark: "Monthly return above benchmark",
  sip: "SIP performance",
};
const PERIODS = [
  { months: 12, label: "1 year" },
  { months: 36, label: "3 years" },
  { months: 60, label: "5 years" },
];
const OPENING_MONTHS = 36;
const MAX_DIGITS = 8;

const CARD = "rounded-3xl border border-slate-800 bg-[var(--surface-1)]";
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";
const SELECT = `min-h-11 cursor-pointer rounded-xl border border-slate-700 bg-[var(--surface-1)] px-2.5 font-semibold ${FOCUS}`;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

function MonthPicker({ label, value, years, onChange }: { label: string; value: MonthKey; years: number[]; onChange: (key: MonthKey) => void }) {
  return (
    <fieldset className="flex items-center gap-2">
      <legend className="float-left w-11 font-semibold">{label}</legend>
      <select
        aria-label={`${label} month`}
        value={value % 12}
        onChange={(e) => onChange(yearOf(value) * 12 + Number(e.target.value))}
        className={SELECT}
      >
        {SHORT_MONTHS.map((name, i) => (
          <option key={name} value={i}>{name}</option>
        ))}
      </select>
      <select
        aria-label={`${label} year`}
        value={yearOf(value)}
        onChange={(e) => onChange(Number(e.target.value) * 12 + (value % 12))}
        className={SELECT}
      >
        {years.map((year) => (
          <option key={year} value={year}>{year}</option>
        ))}
      </select>
    </fieldset>
  );
}

/** The graph a fund page is built around, and the figures for the months it
 * shows. All tabs share one choice of months. `opening` is what a shared
 * link asked for; whatever this fund does not have falls back to the usual. */
export function FundGraph({ data, benchmark, opening }: { data: FundGraphData; benchmark: string; opening: Partial<GraphView> }) {
  const { months } = data;
  const first = months[0].key;
  const last = months[months.length - 1].key;
  const withBenchmark = useMemo(() => benchmarkSpan(months), [months]);
  const tabs: GraphTab[] = withBenchmark ? ["monthly", "benchmark", "sip"] : ["monthly", "sip"];
  const periods = PERIODS.filter((period) => period.months <= months.length);

  const { from: askedFrom = first, to: askedTo = last } = opening;
  const customFits = periods.length > 0 && opening.period === "custom" && askedFrom <= last && askedTo >= first;
  const [tab, setTab] = useState<GraphTab>(opening.tab && tabs.includes(opening.tab) ? opening.tab : "monthly");
  const [period, setPeriod] = useState<GraphView["period"]>(
    customFits
      ? "custom"
      : ((periods.find((p) => p.months === opening.period) ?? periods.findLast((p) => p.months <= OPENING_MONTHS))?.months ?? "all"),
  );
  const [custom, setCustom] = useState(
    customFits ? { from: clamp(askedFrom, first, last), to: clamp(askedTo, first, last) } : { from: first, to: last },
  );
  const [amount, setAmount] = useState(opening.amount ?? 10_000);
  const [draft, setDraft] = useState<string | null>(null);
  const [sipDay, setSipDay] = useState(opening.sipDay ?? 5);
  const tabButtons = useRef<Partial<Record<GraphTab, HTMLButtonElement | null>>>({});

  const limits: Span = tab === "benchmark" && withBenchmark ? withBenchmark : { from: 0, to: months.length - 1 };
  const wanted: Span =
    period === "custom"
      ? { from: custom.from - first, to: custom.to - first }
      : { from: period === "all" ? 0 : limits.to - period + 1, to: limits.to };
  const from = Math.max(wanted.from, limits.from);
  const to = Math.min(wanted.to, limits.to);
  const shown = months.slice(from, to + 1);
  const shownKey = `${from}-${to}`;

  const sip = useMemo(
    () => (tab === "sip" ? runSip(data, { from, to }, amount, sipDay) : null),
    [tab, data, from, to, amount, sipDay],
  );

  useEffect(() => {
    setSharedView(
      from <= to
        ? {
            view: { tab, period, ...custom, amount, sipDay },
            first: first + from,
            last: first + to,
            newest: to === months.length - 1,
          }
        : null,
    );
    return () => setSharedView(null);
  }, [tab, period, custom, amount, sipDay, first, from, to, months]);

  function changeCustom(change: Partial<typeof custom>) {
    const next = { ...custom, ...change };
    next.from = clamp(next.from, first, last);
    next.to = clamp(next.to, first, last);
    // The end that was just changed stays; the other one follows it.
    if (next.from > next.to) {
      if (change.from !== undefined) next.to = next.from;
      else next.from = next.to;
    }
    setCustom(next);
  }

  function moveTab(event: React.KeyboardEvent) {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    const next = tabs[(tabs.indexOf(tab) + move + tabs.length) % tabs.length];
    setTab(next);
    tabButtons.current[next]?.focus();
  }

  const years = Array.from({ length: yearOf(last) - yearOf(first) + 1 }, (_, i) => yearOf(first) + i);
  const cutShort = tab === "benchmark" && (from > wanted.from || to < (period === "custom" ? wanted.to : months.length - 1));

  return (
    <>
      <section className={`${CARD} px-3.5 pb-4 pt-2.5 sm:px-7 sm:pb-6 sm:pt-4`}>
        <div
          role="tablist"
          aria-label="What the graph shows"
          className={`grid gap-2.5 border-b border-slate-800 sm:flex sm:gap-7 ${
            tabs.length === 3 ? "grid-cols-[min-content_minmax(0,1fr)_min-content]" : "grid-cols-[auto_auto] justify-start gap-7"
          }`}
        >
          {tabs.map((id) => (
            <button
              key={id}
              ref={(button) => {
                tabButtons.current[id] = button;
              }}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-controls="graph"
              aria-selected={tab === id}
              tabIndex={tab === id ? 0 : -1}
              onClick={() => setTab(id)}
              onKeyDown={moveTab}
              className={`-mb-px min-h-12 min-w-min border-b-[3px] py-2 text-left text-[13.5px] font-semibold leading-tight sm:text-[17px] ${FOCUS} focus-visible:ring-inset ${
                tab === id ? "border-indigo-500 text-indigo-300" : "border-transparent text-slate-400"
              }`}
            >
              {TAB_NAMES[id]}
            </button>
          ))}
        </div>

        <div role="tabpanel" id="graph" aria-labelledby={`tab-${tab}`}>
          {tab === "sip" && (
            <div className="mt-4 flex flex-wrap items-center gap-2.5 font-semibold">
              <label>
                Every month I put in{" "}
                <span className="ml-1 inline-flex h-11 items-center rounded-xl border border-slate-700 pl-3 focus-within:border-indigo-500">
                  ₹
                  <input
                    inputMode="numeric"
                    autoComplete="off"
                    value={draft ?? amount.toLocaleString("en-IN")}
                    onBlur={() => setDraft(null)}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      // An empty box keeps the last amount, so the graph stays.
                      const typed = Number(e.target.value.split(".")[0].replace(/\D/g, "").slice(0, MAX_DIGITS));
                      if (typed) setAmount(typed);
                    }}
                    className="w-26 bg-transparent px-2 focus:outline-none"
                  />
                </span>
              </label>
              <label>
                on the{" "}
                <select value={sipDay} onChange={(e) => setSipDay(Number(e.target.value))} className={`ml-1 ${SELECT}`}>
                  {Array.from({ length: MAX_SIP_DAY }, (_, i) => (
                    <option key={i} value={i + 1}>{ordinal(i + 1)}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {shown.length === 0 ? (
            <p className="py-16 text-center text-slate-400">We have no benchmark figures for these months.</p>
          ) : sip ? (
            sip.points.length > 0 ? (
              <SipGraph key={shownKey} points={sip.points} months={shown} />
            ) : (
              <p className="py-16 text-center text-slate-400">No SIP could be bought in these months on this date.</p>
            )
          ) : (
            <BarGraph key={`${tab}-${shownKey}`} months={shown} benchmark={tab === "benchmark" ? benchmark : null} />
          )}
        </div>

        {periods.length > 0 && (
          <div role="group" aria-label="Months shown in the graph" className="mx-auto mt-4 flex max-w-[460px] gap-1 rounded-[18px] bg-[var(--surface-2)] p-1">
            {[...periods, { months: "custom" as const, label: "Custom" }].map(({ months: value, label }) => (
              <button
                key={label}
                type="button"
                aria-pressed={period === value}
                aria-expanded={value === "custom" ? period === "custom" : undefined}
                onClick={() => setPeriod(value)}
                className={`min-h-11 flex-auto rounded-[14px] px-2 text-[15px] font-semibold ${FOCUS} ${
                  period === value ? "bg-indigo-500 text-[#ffffff]" : ""
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {period === "custom" && (
          <div className="mt-3.5 flex flex-wrap justify-center gap-x-6 gap-y-3">
            <MonthPicker label="From" value={custom.from} years={years} onChange={(key) => changeCustom({ from: key })} />
            <MonthPicker label="To" value={custom.to} years={years} onChange={(key) => changeCustom({ to: key })} />
          </div>
        )}
        {periods.length < PERIODS.length && !cutShort && (
          <p className="mt-3.5 text-center text-sm text-slate-400">We have this fund’s monthly changes from {monthName(first)}.</p>
        )}
        {cutShort && withBenchmark && (
          <p className="mt-3.5 text-center text-sm text-slate-400">
            We have this benchmark from {monthName(months[withBenchmark.from].key)} to {monthName(months[withBenchmark.to].key)}.
          </p>
        )}
        {tab === "sip" && (
          <p className="mt-4">
            Past performance may or may not be sustained in future and is not a guarantee of any future returns.
          </p>
        )}
      </section>

      {shown.length > 0 && (!sip || sip.points.length > 0) && (
        <section className={`${CARD} px-[18px] py-5 sm:p-6`}>
          <h2 className="text-xl font-semibold">
            {monthName(shown[0].key)}
            {shown.length > 1 && ` to ${monthName(shown[shown.length - 1].key)}`}
          </h2>
          {tab === "monthly" && <MonthlyFigures months={shown} />}
          {tab === "benchmark" && <BenchmarkFigures months={shown} />}
          {sip && (
            <>
              <SipFigures sip={sip} />
              <Purchases key={shownKey} sip={sip} amount={amount} />
            </>
          )}
        </section>
      )}
    </>
  );
}
