"use client";

import type { ReactNode } from "react";

import { formatSpokenRupees } from "@/lib/format";
import { growOnce, MAX_GROWTH, MIN_GROWTH, monthlyForGoal, START_GROWTH, yearByYear } from "@/lib/savings";
import { useSharedInputs, type InputRule } from "@/lib/sharedInputs";
import { AmountField, SliderField } from "./Fields";
import { EmptyResult, ResultCard, resultRupees, YearTable, yearsText } from "./Result";
import { ShareResult } from "./ShareResult";

const percent = (value: number) => `${value}%`;

/** A second, slower rate, so no answer stands alone as if it were certain. */
const slowerGrowth = (growth: number) => Math.max(MIN_GROWTH, growth - 4);

const YEARS: InputRule = { name: "years", start: 10, min: 1, max: 40, step: 1 };
const GROWTH: InputRule = { name: "growth", start: START_GROWTH, min: MIN_GROWTH, max: MAX_GROWTH, step: 0.5 };

function Layout({
  fields,
  result,
  share,
  table,
}: {
  fields: ReactNode;
  result: ReactNode;
  share?: ReactNode;
  table?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
      <div className="space-y-7 rounded-[28px] border border-slate-800 bg-[var(--surface-1)] p-5 sm:p-7">{fields}</div>
      <div className="space-y-5">
        {result}
        {share}
        <p className="text-sm text-slate-300">
          You choose the growth rate. It is an assumption, not a forecast, and no fund promises it. Real growth goes up
          and down, and you can lose money. Tax and charges are not taken out. Past performance may or may not be
          sustained in future and is not a guarantee of any future returns.
        </p>
        {table}
      </div>
    </div>
  );
}

/** Fields most people can skip, so the answer stays close on a phone. */
function MoreOptions({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="border-t border-slate-800 pt-5">
      <summary className="cursor-pointer rounded-md font-semibold text-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
        {title}
      </summary>
      <div className="mt-5 space-y-7">{children}</div>
    </details>
  );
}

function YearsField({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <SliderField label="For how long?" value={value} onChange={onChange} min={YEARS.min} max={YEARS.max} format={yearsText} />;
}

function GrowthField({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <SliderField
      label="If it grows each year by"
      hint="Nobody knows this in advance. Try a low number too."
      value={value}
      onChange={onChange}
      min={MIN_GROWTH}
      max={MAX_GROWTH}
      step={0.5}
      format={percent}
    />
  );
}

const MONTHLY_INPUTS = {
  monthly: { name: "monthly", start: 5000, min: 0, max: 1e6, step: 1 },
  years: YEARS,
  growth: GROWTH,
  stepUp: { name: "raise", start: 0, min: 0, max: 20, step: 1 },
};

export function MonthlyCalculator() {
  const { values, set, query } = useSharedInputs(MONTHLY_INPUTS);
  const { monthly, years, growth, stepUp } = values;

  const rows = yearByYear({ monthly, growthPct: growth, years, stepUpPct: stepUp });
  const { putIn, value } = rows[years - 1];
  const slower = slowerGrowth(growth);
  const slowerValue = yearByYear({ monthly, growthPct: slower, years, stepUpPct: stepUp })[years - 1].value;

  return (
    <Layout
      fields={
        <>
          <AmountField
            label="How much will you save each month?"
            value={monthly}
            onChange={set("monthly")}
            presets={[1000, 5000, 10000, 25000]}
            max={1e6}
          />
          <YearsField value={years} onChange={set("years")} />
          <GrowthField value={growth} onChange={set("growth")} />
          <MoreOptions title="Saving more each year?">
            <SliderField
              label="Raise the amount every year by"
              hint="Leave it at 0% to save the same amount throughout."
              value={stepUp}
              onChange={set("stepUp")}
              min={0}
              max={20}
              format={percent}
            />
          </MoreOptions>
        </>
      }
      result={
        monthly === 0 ? (
          <EmptyResult>Enter a monthly amount to see what it could become.</EmptyResult>
        ) : (
          <ResultCard
            question={`After ${yearsText(years)} you could have`}
            answer={resultRupees(value)}
            putIn={putIn}
            growth={value - putIn}
          >
            {stepUp > 0 && (
              <p>
                In the last year you would be saving{" "}
                <b>{resultRupees(monthly * (1 + stepUp / 100) ** (years - 1))} a month</b>.
              </p>
            )}
            {slower < growth && (
              <p>
                If it grows by only {percent(slower)} a year: <b>{resultRupees(slowerValue)}</b>
              </p>
            )}
          </ResultCard>
        )
      }
      share={
        monthly > 0 && (
          <ShareResult
            query={query}
            message={`Saving ${resultRupees(monthly)} a month for ${yearsText(years)}${stepUp > 0 ? `, raised by ${percent(stepUp)} every year,` : ""} could become ${resultRupees(value)} if it grows ${percent(growth)} a year.`}
          />
        )
      }
      table={monthly > 0 && <YearTable rows={rows} />}
    />
  );
}

const GOAL_INPUTS = {
  target: { name: "goal", start: 1000000, min: 0, max: 1e9, step: 1 },
  years: YEARS,
  growth: GROWTH,
  saved: { name: "saved", start: 0, min: 0, max: 1e9, step: 1 },
  priceRise: { name: "prices", start: 0, min: 0, max: 12, step: 1 },
};

export function GoalCalculator() {
  const { values, set, query } = useSharedInputs(GOAL_INPUTS);
  const { target, years, growth, saved, priceRise } = values;

  const futureTarget = growOnce(target, priceRise, years);
  const monthly = monthlyForGoal(futureTarget, saved, growth, years);
  const rows = yearByYear({ start: saved, monthly, growthPct: growth, years });
  const { putIn, value } = rows[years - 1];
  const slower = slowerGrowth(growth);
  const slowerMonthly = monthlyForGoal(futureTarget, saved, slower, years);

  return (
    <Layout
      fields={
        <>
          <AmountField
            label="How much money do you need?"
            value={target}
            onChange={set("target")}
            presets={[500000, 1000000, 2500000, 10000000]}
            max={1e9}
          />
          <YearsField value={years} onChange={set("years")} />
          <GrowthField value={growth} onChange={set("growth")} />
          <MoreOptions title="Rising prices, or money already saved?">
            <SliderField
              label="Its price goes up each year by"
              hint="For a goal like college or a home, which may cost more by then. Leave it at 0% if you need exactly this amount."
              value={priceRise}
              onChange={set("priceRise")}
              min={0}
              max={12}
              format={percent}
            />
            <AmountField label="Already saved for this (if any)" value={saved} onChange={set("saved")} max={1e9} />
          </MoreOptions>
        </>
      }
      result={
        target === 0 ? (
          <EmptyResult>Enter the amount you need to see how much to save each month.</EmptyResult>
        ) : (
          <ResultCard
            question={
              monthly === 0
                ? "What you have already saved could be enough"
                : `To reach ${formatSpokenRupees(futureTarget)} in ${yearsText(years)}, save each month`
            }
            answer={monthly === 0 ? resultRupees(value) : resultRupees(monthly)}
            putIn={putIn}
            growth={value - putIn}
          >
            {priceRise > 0 && (
              <p>
                What costs {formatSpokenRupees(target)} today would cost <b>{resultRupees(futureTarget)}</b> by then.
              </p>
            )}
            {slower < growth && slowerMonthly > 0 && (
              <p>
                If it grows by only {percent(slower)} a year, you would need{" "}
                <b>{resultRupees(slowerMonthly)} a month</b>.
              </p>
            )}
          </ResultCard>
        )
      }
      share={
        target > 0 && (
          <ShareResult
            query={query}
            message={
              monthly === 0
                ? `${resultRupees(saved)} already saved could become ${resultRupees(value)} in ${yearsText(years)} if it grows ${percent(growth)} a year. The goal is ${resultRupees(futureTarget)}.`
                : `To reach ${resultRupees(futureTarget)} in ${yearsText(years)}, save ${resultRupees(monthly)} a month${saved > 0 ? ` on top of ${resultRupees(saved)} already saved` : ""}, if it grows ${percent(growth)} a year.`
            }
          />
        )
      }
      table={target > 0 && <YearTable rows={rows} />}
    />
  );
}

const ONE_TIME_INPUTS = {
  amount: { name: "amount", start: 100000, min: 0, max: 1e9, step: 1 },
  years: YEARS,
  growth: GROWTH,
};

export function OneTimeCalculator() {
  const { values, set, query } = useSharedInputs(ONE_TIME_INPUTS);
  const { amount, years, growth } = values;

  const rows = yearByYear({ start: amount, growthPct: growth, years });
  const { value } = rows[years - 1];
  const slower = slowerGrowth(growth);

  return (
    <Layout
      fields={
        <>
          <AmountField
            label="How much will you invest once?"
            value={amount}
            onChange={set("amount")}
            presets={[10000, 50000, 100000, 500000]}
            max={1e9}
          />
          <YearsField value={years} onChange={set("years")} />
          <GrowthField value={growth} onChange={set("growth")} />
        </>
      }
      result={
        amount === 0 ? (
          <EmptyResult>Enter an amount to see what it could become.</EmptyResult>
        ) : (
          <ResultCard
            question={`After ${yearsText(years)} you could have`}
            answer={resultRupees(value)}
            putIn={amount}
            growth={value - amount}
          >
            {slower < growth && (
              <p>
                If it grows by only {percent(slower)} a year: <b>{resultRupees(growOnce(amount, slower, years))}</b>
              </p>
            )}
          </ResultCard>
        )
      }
      share={
        amount > 0 && (
          <ShareResult
            query={query}
            message={`${resultRupees(amount)} invested once could become ${resultRupees(value)} after ${yearsText(years)} if it grows ${percent(growth)} a year.`}
          />
        )
      }
      table={amount > 0 && <YearTable rows={rows} />}
    />
  );
}
