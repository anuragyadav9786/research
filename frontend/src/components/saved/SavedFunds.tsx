"use client";

import { useState } from "react";
import Link from "next/link";

import { comparePath, MAX_COMPARED } from "@/lib/compareFunds";
import { plainCategory } from "@/lib/plainCategory";
import { toggleSavedFund, useSavedFunds } from "@/lib/savedFunds";

export function SavedFunds() {
  const funds = useSavedFunds();
  const [ticked, setTicked] = useState<number[]>([]);

  if (funds === null) return <p className="text-slate-400">Loading your list…</p>;
  if (funds.length === 0) {
    return (
      <div className="rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-6">
        <p>You have not saved any funds yet. Open a fund and press “Save fund”.</p>
        <Link href="/research" className="mt-4 inline-block rounded-full bg-indigo-500 px-6 py-3 font-semibold text-[#ffffff] hover:bg-indigo-700">
          Find a fund
        </Link>
      </div>
    );
  }

  const chosen = ticked.filter((id) => funds.some((f) => f.id === id));
  const full = chosen.length >= MAX_COMPARED;

  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {funds.map((fund) => {
          const on = chosen.includes(fund.id);
          return (
            <li key={fund.id} className="flex items-center gap-4 rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-4 shadow-sm">
              {funds.length > 1 && (
                <input
                  type="checkbox"
                  aria-label={`Compare ${fund.name}`}
                  checked={on}
                  disabled={!on && full}
                  onChange={() => setTicked(on ? chosen.filter((id) => id !== fund.id) : [...chosen, fund.id])}
                  className="h-5 w-5 flex-none accent-indigo-500"
                />
              )}
              <Link href={`/research/${fund.id}`} className="min-w-0 flex-1 rounded-sm hover:text-indigo-500">
                <span className="block font-semibold">{fund.name}</span>
                <span className="block text-sm text-slate-400">{plainCategory(fund.category)?.label ?? fund.category}</span>
              </Link>
              <button
                type="button"
                aria-label={`Remove ${fund.name}`}
                onClick={() => toggleSavedFund(fund)}
                className="min-h-10 flex-none rounded-full px-3 text-sm text-slate-400 underline underline-offset-4 hover:text-slate-200"
              >
                Remove
              </button>
            </li>
          );
        })}
      </ul>
      {funds.length > 1 &&
        (chosen.length >= 2 ? (
          <Link href={comparePath(chosen)} className="inline-block rounded-full bg-indigo-500 px-6 py-3 font-semibold text-[#ffffff] hover:bg-indigo-700">
            Compare these {chosen.length} funds
          </Link>
        ) : (
          <p className="text-sm text-slate-400">Tick two to {MAX_COMPARED} funds to compare them.</p>
        ))}
    </div>
  );
}
