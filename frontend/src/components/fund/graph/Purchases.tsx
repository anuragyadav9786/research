"use client";

import { useRef, useState } from "react";

import { changeColour, dayName, formatChange, formatMoney, type Sip } from "@/lib/fundGraph";

const FEW = 6;

/** Every monthly SIP payment as a purchase of its own, first one first. */
export function Purchases({ sip, amount }: { sip: Sip; amount: number }) {
  const [all, setAll] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);
  const { purchases } = sip;
  const someYearly = purchases.some(({ yearly }) => yearly !== null);
  const someYoung = purchases.some(({ yearly }) => yearly === null);
  const xirr = !someYearly
    ? "These are all under a year old, so there is no XIRR yet."
    : someYoung
      ? "XIRR is the return a year, so purchases under a year old show only the absolute return."
      : "XIRR is the return a year.";

  return (
    <div>
      <h3 ref={top} className="mt-6 scroll-mt-20 text-[17px] font-semibold">
        Each SIP as its own purchase
      </h3>
      <p className="text-sm text-slate-400">
        What each {formatMoney(amount)} became by {dayName(sip.points[sip.points.length - 1].day)}, first purchase first.{" "}
        {xirr}
      </p>
      <table className="mt-2.5 w-full text-right text-[13.5px] tabular-nums sm:text-[15px] [&_td]:border-t [&_td]:border-slate-800 [&_td]:px-1 [&_td]:py-2 [&_th]:px-1 [&_th]:py-2">
        <thead className="align-bottom text-[13px] text-slate-400 [&_th]:font-semibold">
          <tr>
            <th scope="col" className="text-left">Bought on</th>
            <th scope="col">Became</th>
            <th scope="col">Absolute return</th>
            {someYearly && <th scope="col">XIRR</th>}
          </tr>
        </thead>
        <tbody>
          {(all ? purchases : purchases.slice(0, FEW)).map(({ day, worth, gain, yearly }, i) => (
            <tr key={i}>
              <td className="text-left">{dayName(day)}</td>
              <td>{formatMoney(worth)}</td>
              <td className={changeColour(gain)}>{formatChange(gain)}</td>
              {someYearly && (
                <td className={yearly === null ? "text-slate-400" : changeColour(yearly)}>
                  {yearly === null ? "–" : formatChange(yearly)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {purchases.length > FEW && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => {
            if (all) top.current?.scrollIntoView();
            setAll(!all);
          }}
          className="mt-3.5 min-h-12 w-full rounded-2xl border border-slate-700 text-[15px] font-semibold text-indigo-300 hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          {all ? "Show fewer" : `Show all ${purchases.length} purchases`}
        </button>
      )}
    </div>
  );
}
