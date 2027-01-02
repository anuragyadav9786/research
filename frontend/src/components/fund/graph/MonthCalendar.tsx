"use client";

import { useState } from "react";

import { changeColour, formatChange, monthName, SHORT_MONTHS, yearOf } from "@/lib/fundGraph";
import type { StoryMonth } from "@/lib/monthStory";

/** A change this big gets the strongest colour. */
const FULL_COLOUR = 0.08;

function tint(change: number): string {
  const strength = 14 + Math.min(1, Math.abs(change) / FULL_COLOUR) * 46;
  return `color-mix(in srgb, var(--${change < 0 ? "fall" : "gain"}) ${strength.toFixed(0)}%, var(--surface-1))`;
}

/** Every month we have, one square each, so a whole history fits on a phone. */
export function MonthCalendar({ months }: { months: StoryMonth[] }) {
  const [picked, setPicked] = useState<StoryMonth>(months[months.length - 1]);
  const byKey = new Map(months.map((month) => [month.key, month]));
  const years = [...new Set(months.map(({ key }) => yearOf(key)))].reverse();

  return (
    <section className="rounded-3xl border border-slate-800 bg-[var(--surface-1)] px-[18px] py-5 sm:p-6">
      <h2 className="text-xl font-semibold">Every month at a glance</h2>
      <p className="text-slate-400">Green went up, orange went down. A stronger colour is a bigger move. Tap a month to read it.</p>
      <p aria-live="polite" className="mt-3">
        {monthName(picked.key)}: <b className={`tabular-nums ${changeColour(picked.fund)}`}>{formatChange(picked.fund)}</b>
      </p>
      <table className="mt-2 w-full table-fixed border-separate border-spacing-[3px] text-center text-xs tabular-nums">
        <thead>
          <tr>
            <th scope="col" className="w-9 text-left sm:w-12">
              <span className="sr-only">Year</span>
            </th>
            {SHORT_MONTHS.map((name) => (
              <th key={name} scope="col" abbr={name} className="font-medium text-slate-400">
                <span className="sm:hidden">{name[0]}</span>
                <span className="max-sm:hidden">{name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {years.map((year) => (
            <tr key={year}>
              <th scope="row" className="text-left font-medium text-slate-400">{year}</th>
              {SHORT_MONTHS.map((name, i) => {
                const month = byKey.get(year * 12 + i);
                if (!month) return <td key={name} />;
                return (
                  <td
                    key={name}
                    onClick={() => setPicked(month)}
                    onPointerEnter={(event) => event.pointerType === "mouse" && setPicked(month)}
                    style={{ backgroundColor: formatChange(month.fund) === "0.0%" ? "var(--surface-2)" : tint(month.fund) }}
                    className={`h-8 cursor-pointer rounded-[5px] ${picked.key === month.key ? "outline-2 outline-indigo-500" : ""}`}
                  >
                    <span className="max-sm:sr-only">{formatChange(month.fund).replace("%", "")}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
