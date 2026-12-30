"use client";

import { useMemo, useState } from "react";

import type { PickedFund } from "@/components/fund/FundSearchBox";
import type { FundSuggestion } from "@/lib/fundNames";
import { plainCategory } from "@/lib/plainCategory";
import { MIN_LETTERS, useFundNames, useFundSuggestions } from "@/lib/useFundSuggestions";

const SUGGESTIONS = 8;

/** Type a name and pick a fund. When swapping a fund, funds of the same kind
 * are listed first, by name: this is a list, not a recommendation. */
export function FundPicker({
  label,
  chosen,
  sameKindAs,
  onPick,
  onCancel,
}: {
  label: string;
  chosen: number[];
  sameKindAs?: string;
  onPick: (fund: PickedFund) => void;
  onCancel?: () => void;
}) {
  const [text, setText] = useState("");
  const [used, setUsed] = useState(sameKindAs !== undefined);
  const names = useFundNames(used);
  const { funds: matches } = useFundSuggestions(names, text, SUGGESTIONS);
  const typing = text.trim().length >= MIN_LETTERS;

  const sameKind = useMemo(
    () =>
      sameKindAs && names
        ? names.filter((f) => f.category === sameKindAs).sort((a, b) => (a.plain < b.plain ? -1 : 1))
        : [],
    [names, sameKindAs],
  );
  const shown: FundSuggestion[] | null = typing ? matches : sameKind.length ? sameKind : null;
  const free = shown?.filter((fund) => !chosen.includes(fund.id));

  return (
    <div
      className="relative"
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel?.();
      }}
    >
      <div className="flex items-end gap-2">
        <label className="block min-w-0 flex-1 text-sm font-semibold">
          {label}
          <input
            type="search"
            autoComplete="off"
            autoFocus={sameKindAs !== undefined}
            value={text}
            onFocus={() => setUsed(true)}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type a fund name…"
            className="mt-1 h-12 w-full rounded-2xl border-2 border-slate-800 bg-[var(--surface-1)] px-4 text-base font-normal focus:border-indigo-500 focus:outline-none"
          />
        </label>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="h-12 rounded-full px-3 text-sm font-semibold text-indigo-500 hover:bg-slate-900"
          >
            Cancel
          </button>
        )}
      </div>
      {free && (
        <div className="mt-1 max-h-80 overflow-y-auto rounded-2xl border border-slate-800 bg-[var(--surface-1)]">
          {!typing && <p className="px-4 pt-3 text-xs text-slate-500">Same kind of fund, by name</p>}
          <ul aria-label={typing ? "Matching funds" : "Funds of the same kind"}>
            {free.length === 0 && <li className="px-4 py-3 text-sm text-slate-400">No other fund found.</li>}
            {free.map((fund) => (
              <li key={fund.id} className="border-b border-slate-800 last:border-0">
                <button
                  type="button"
                  onClick={() => {
                    setText("");
                    onPick({ id: fund.id, name: fund.scheme_name });
                  }}
                  className="block w-full px-4 py-2.5 text-left hover:bg-slate-900 focus-visible:bg-slate-900"
                >
                  <span className="block text-sm font-semibold">{fund.scheme_name}</span>
                  {typing && (
                    <span className="block text-xs text-slate-500">
                      {plainCategory(fund.category)?.label ?? fund.category}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
