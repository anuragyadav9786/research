"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";

import { AmountField } from "@/components/calculators/Fields";
import type { PickedFund } from "@/components/fund/FundSearchBox";
import { ViewSwitch } from "@/components/fund/ViewSwitch";
import {
  equalShares,
  lastMonth,
  listed,
  MAX_AMOUNT,
  MAX_FUNDS,
  MIN_STARTS,
  mixPath,
  monthName,
  roomFor,
  START_AMOUNTS,
  startsFor,
  toSeries,
  withShare,
  YEARS_DETAILED,
  YEARS_SIMPLE,
  type Series,
  type Settings,
  type Way,
} from "@/lib/fundMix";
import { useMixData } from "@/lib/useMixData";
import type { ViewMode } from "@/lib/viewMode";
import type { MixFund } from "@/types/fundMix";
import { FundPicker } from "./FundPicker";
import { FundRow } from "./FundRow";
import { MixResult, ResultNote, type ReadyMix } from "./MixResult";

// Brings the chart code, which the Simple view does without.
const MixDetails = dynamic(() => import("./MixDetails").then((m) => m.MixDetails), { ssr: false });

const WAYS: [Way, string][] = [
  ["once", "One time"],
  ["monthly", "Every month"],
  ["rising", "Every month, rising 10% a year"],
];
/** Months a fund may be behind the newest one. */
const MAX_LAG = 1;
const CARD = "rounded-[28px] border border-slate-800 bg-[var(--surface-1)] p-5 sm:p-6";

interface Slot {
  id: number;
  share: number;
}

function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; text: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1 rounded-3xl bg-slate-900 p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          disabled={option.disabled}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-11 flex-1 whitespace-nowrap rounded-full px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-40 ${
            option.value === value ? "bg-indigo-500 text-[#ffffff]" : "text-slate-300 hover:bg-slate-800"
          }`}
        >
          {option.text}
        </button>
      ))}
    </div>
  );
}

export function FundMix({ view, initial }: { view: ViewMode; initial: Settings }) {
  const [slots, setSlots] = useState<Slot[]>(initial.funds);
  const [names, setNames] = useState<Record<number, string>>({});
  const [undo, setUndo] = useState<{ slots: Slot[]; handSet: boolean } | null>(null);
  // Until someone sets a share, every fund gets an equal part.
  const [handSet, setHandSet] = useState(initial.funds.length > 0);
  const [chosenWay, setWay] = useState<Way>(initial.way);
  const [amounts, setAmounts] = useState({ ...START_AMOUNTS, [initial.way]: initial.amount });
  const [wantedYears, setYears] = useState(initial.years);
  const slide = useRef<{ i: number; before: Slot[] } | null>(null);

  const detailed = view === "detailed";
  const way = !detailed && chosenWay === "rising" ? "monthly" : chosenWay;
  const yearsWanted = detailed || YEARS_SIMPLE.includes(wantedYears) ? wantedYears : 5;
  const amount = amounts[way];
  const { funds: data, index, retry } = useMixData(slots.map((slot) => slot.id));

  const path = mixPath({ funds: slots, way, amount: amount || START_AMOUNTS[way], years: yearsWanted });
  useEffect(() => {
    // So that a refresh, or the back button, brings the same mix back. Waits
    // for a slider to settle: browsers limit how often this may be done.
    const timer = setTimeout(() => window.history.replaceState(null, "", path), 400);
    return () => clearTimeout(timer);
  }, [path]);

  const shares = slots.map((slot) => slot.share);
  const putShares = (from: Slot[], next: number[]) => setSlots(from.map((slot, i) => ({ ...slot, share: next[i] })));
  const remember = () => setUndo({ slots, handSet });

  function add(fund: PickedFund) {
    if (slots.length >= MAX_FUNDS || slots.some((slot) => slot.id === fund.id)) return;
    remember();
    setNames((now) => ({ ...now, [fund.id]: fund.name }));
    const next = [...slots, { id: fund.id, share: slots.length ? 0 : 100 }];
    if (handSet) setSlots(next);
    else putShares(next, equalShares(next.length));
  }

  function remove(i: number) {
    remember();
    const next = slots.filter((_, j) => j !== i);
    if (!handSet) return putShares(next, equalShares(next.length));
    if (next.length) next[next.length - 1] = { ...next[next.length - 1], share: next[next.length - 1].share + slots[i].share };
    setSlots(next);
    if (next.length < 2) setHandSet(false);
  }

  function swap(i: number, fund: PickedFund) {
    remember();
    setNames((now) => ({ ...now, [fund.id]: fund.name }));
    setSlots(slots.map((slot, j) => (j === i ? { ...slot, id: fund.id } : slot)));
  }

  function slideTo(i: number, share: number) {
    if (slide.current?.i !== i) {
      slide.current = { i, before: slots };
      remember();
      setHandSet(true);
    }
    const { before } = slide.current;
    putShares(before, withShare(before.map((slot) => slot.share), i, share));
  }

  function typeShare(i: number, share: number) {
    remember();
    setHandSet(true);
    putShares(slots, withShare(shares, i, share));
  }

  const nameOf = (id: number) => {
    const state = data[id];
    return typeof state === "object" ? state.name : (names[id] ?? "Your fund");
  };

  // Funds with no share take no part in the results.
  const ready = useMemo(() => {
    const used = slots.filter((slot) => slot.share > 0);
    const states = used.map((slot) => data[slot.id]);
    if (used.length === 0) return { problem: "empty" as const };
    if (states.some((state) => state === "failed")) return { problem: "failed" as const };
    if (!states.every((state): state is MixFund => typeof state === "object")) return { problem: "loading" as const };
    const parts = states.map((fund, i) => ({ fund, share: used[i].share, series: toSeries(fund) }));
    const without = parts.filter((part) => !part.series).map((part) => part.fund.name);
    if (without.length) return { problem: "short" as const, names: without };

    const mix = parts.map((part) => ({ ...part, series: part.series! }));
    // The newest month anything here has. A fund far behind it was closed or
    // merged; an index far behind it is left out.
    const newestMonth = Math.max(...mix.map((part) => lastMonth(part.series)), index ? lastMonth(index) : 0);
    const isCurrent = (series: Series) => newestMonth - lastMonth(series) <= MAX_LAG;
    const stopped = mix.filter((part) => !isCurrent(part.series)).map((part) => part.fund.name);
    if (stopped.length) return { problem: "stopped" as const, names: stopped };
    const market = index && isCurrent(index) ? index : null;
    const end = Math.min(...mix.map((part) => lastMonth(part.series)), market ? lastMonth(market) : newestMonth);
    const from = Math.max(...mix.map((part) => part.series.first));
    const newest = mix.find((part) => part.series.first === from)!.fund.name;
    if (startsFor(from, end, 1) < MIN_STARTS) return { problem: "short" as const, names: [newest] };
    return { mix, from, end, newest, index: market && market.first <= from ? market : null };
  }, [slots, data, index]);

  // A mix too new for the simple choices is offered the shorter ones.
  const offered =
    detailed || (ready.mix && startsFor(ready.from, ready.end, YEARS_SIMPLE[0]) < MIN_STARTS)
      ? YEARS_DETAILED
      : YEARS_SIMPLE;
  const fits = (y: number) => !ready.mix || startsFor(ready.from, ready.end, y) >= MIN_STARTS;
  const years = offered.filter((y) => y <= yearsWanted && fits(y)).pop() ?? 1;

  const result: ReadyMix | null =
    ready.mix && amount > 0
      ? { ...ready, plan: { way, amount }, years, shortFor: years < yearsWanted ? yearsWanted : null }
      : null;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Test a mix of funds</h1>
          <p className="mt-1 text-slate-400">Pick your funds and see how they would have done together.</p>
        </div>
        <ViewSwitch path={path} view={view} />
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-5">
          <section className={CARD}>
            <h2 className="text-lg font-bold">1. Pick your funds</h2>
            {slots.length > 0 && <p className="text-sm text-slate-400">Tap a name to swap it.</p>}
            <ul>
              {slots.map((slot, i) => (
                <FundRow
                  key={slot.id}
                  name={nameOf(slot.id)}
                  state={data[slot.id]}
                  share={slot.share}
                  room={i > 0 && i < slots.length - 1 ? roomFor(shares, i) : null}
                  only={slots.length === 1}
                  last={i === slots.length - 1}
                  chosen={slots.map((s) => s.id)}
                  onSlide={(share) => slideTo(i, share)}
                  onSlideEnd={() => {
                    slide.current = null;
                  }}
                  onType={(share) => typeShare(i, share)}
                  onSwap={(fund) => swap(i, fund)}
                  onRemove={() => remove(i)}
                  onRetry={() => retry(slot.id)}
                />
              ))}
            </ul>
            {slots.length > 1 && (
              <p className="mt-3 text-sm text-slate-400">
                Set the shares from the top down. A change only moves the funds below it, starting with the last one.
              </p>
            )}
            <div className="mt-4 space-y-3">
              {slots.length < MAX_FUNDS ? (
                <FundPicker
                  key={slots.length}
                  label={slots.length ? "Add another fund" : "Your first fund"}
                  chosen={slots.map((s) => s.id)}
                  onPick={add}
                />
              ) : (
                <p className="text-sm text-slate-400">Five funds is the most.</p>
              )}
              {undo && (
                <button
                  type="button"
                  onClick={() => {
                    setSlots(undo.slots);
                    setHandSet(undo.handSet);
                    setUndo(null);
                  }}
                  className="h-11 w-full rounded-full border border-slate-700 text-sm font-semibold hover:bg-slate-900"
                >
                  Undo last change
                </button>
              )}
            </div>
          </section>

          <section className={`${CARD} space-y-5`}>
            <h2 className="text-lg font-bold">2. Choose your money</h2>
            <Choices
              label="How you invest"
              value={way}
              onChange={setWay}
              options={WAYS.filter(([key]) => detailed || key !== "rising").map(([value, text]) => ({ value, text }))}
            />
            <AmountField
              label={way === "once" ? "Amount" : way === "monthly" ? "Amount each month" : "Amount each month, in the first year"}
              value={amount}
              max={MAX_AMOUNT}
              onChange={(value) => setAmounts((now) => ({ ...now, [way]: value }))}
            />
            <div>
              <p className="mb-2 font-semibold">
                {way === "once" ? "How long ago did you invest?" : "How long ago did you start?"}
              </p>
              <Choices
                label="Years"
                value={years}
                onChange={setYears}
                options={offered.map((y) => ({ value: y, text: y === 1 ? "1 year" : `${y} years`, disabled: !fits(y) }))}
              />
            </div>
          </section>
        </div>

        <div className="space-y-5">
          {result ? (
            <>
              <MixResult mix={result} />
              {detailed && <MixDetails mix={result} />}
              <p className="text-sm text-slate-400">
                Past performance may or may not be sustained in future. This is not advice to buy or sell any fund. Tax
                and exit charges are not counted. Returns are for the Direct plan, using the first price of each month up
                to {monthName(result.end)}.
              </p>
            </>
          ) : (
            <ResultNote busy={ready.problem === "loading"}>
              {ready.problem === "empty" && "Pick a fund to see what your money would be worth now."}
              {ready.problem === "loading" && "Getting past prices. A fund nobody has opened before can take a minute."}
              {ready.problem === "failed" && "One of your funds did not load. Try it again, or remove it."}
              {ready.problem === "short" &&
                `${listed(ready.names)} ${ready.names.length > 1 ? "have" : "has"} less than two years of past prices we can use. Pick an older fund.`}
              {ready.problem === "stopped" &&
                `${listed(ready.names)} ${ready.names.length > 1 ? "have" : "has"} no recent prices. Pick another fund.`}
              {!ready.problem && "Enter an amount to see what it would be worth now."}
            </ResultNote>
          )}
        </div>
      </div>
    </>
  );
}
