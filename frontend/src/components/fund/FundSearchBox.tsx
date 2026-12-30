"use client";

import { useState } from "react";

import { plainCategory } from "@/lib/plainCategory";
import { useFundNames, useFundSuggestions } from "@/lib/useFundSuggestions";

const SUGGESTIONS = 6;

export interface PickedFund {
  id: number;
  name: string;
}

/** Type a name, pick the fund from the matches. */
export function FundSearchBox({
  label,
  picked,
  onPick,
}: {
  label: string;
  picked: PickedFund | null;
  onPick: (fund: PickedFund | null) => void;
}) {
  const [text, setText] = useState(picked?.name ?? "");
  const [used, setUsed] = useState(false);
  const { funds } = useFundSuggestions(useFundNames(used), picked ? "" : text, SUGGESTIONS);

  return (
    <div className="relative min-w-0 flex-1">
      <label className="block text-sm font-semibold">
        {label}
        <input
          type="search"
          autoComplete="off"
          value={text}
          onFocus={() => setUsed(true)}
          onChange={(e) => {
            setText(e.target.value);
            onPick(null);
          }}
          placeholder="Type a fund name…"
          className={`mt-1 h-12 w-full rounded-2xl border-2 bg-[var(--surface-1)] px-4 font-normal focus:outline-none focus:border-indigo-500 ${
            picked ? "border-indigo-500" : "border-slate-800"
          }`}
        />
      </label>
      {funds && (
        <ul
          aria-label={`Matches for ${label.toLowerCase()}`}
          className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-2xl border border-slate-800 bg-[var(--surface-1)] shadow-lg"
        >
          {funds.length === 0 && <li className="px-4 py-3 text-sm text-slate-400">No fund found.</li>}
          {funds.map((fund) => (
            <li key={fund.id} className="border-b border-slate-800 last:border-0">
              <button
                type="button"
                onClick={() => {
                  setText(fund.scheme_name);
                  onPick({ id: fund.id, name: fund.scheme_name });
                }}
                className="block w-full px-4 py-2.5 text-left hover:bg-slate-900 focus-visible:bg-slate-900"
              >
                <span className="block text-sm font-semibold">{fund.scheme_name}</span>
                <span className="block text-xs text-slate-500">{plainCategory(fund.category)?.label ?? fund.category}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
