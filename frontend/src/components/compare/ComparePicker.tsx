"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { plainCategory } from "@/lib/plainCategory";
import type { FundSummary } from "@/types/fund";

export interface PickedFund {
  id: number;
  name: string;
}

function FundBox({
  label,
  picked,
  onPick,
}: {
  label: string;
  picked: PickedFund | null;
  onPick: (fund: PickedFund | null) => void;
}) {
  const [text, setText] = useState(picked?.name ?? "");
  const [results, setResults] = useState<{ term: string; funds: FundSummary[] } | null>(null);
  const term = picked ? "" : text.trim();

  useEffect(() => {
    if (term.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      fetch(`/search-suggestions?q=${encodeURIComponent(term)}`)
        .then(async (response) => {
          if (!response.ok) throw new Error("Suggestions unavailable");
          const body: { items: FundSummary[] } = await response.json();
          if (!cancelled) setResults({ term, funds: body.items });
        })
        .catch(() => {
          if (!cancelled) setResults(null);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [term]);

  const funds = results && results.term === term ? results.funds : null;

  return (
    <div className="relative min-w-0 flex-1">
      <label className="block text-sm font-semibold">
        {label}
        <input
          type="search"
          autoComplete="off"
          value={text}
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

/** Two type-to-search boxes, in place of two drop-downs listing every fund. */
export function ComparePicker({ initialA, initialB }: { initialA: PickedFund | null; initialB: PickedFund | null }) {
  const router = useRouter();
  const [a, setA] = useState(initialA);
  const [b, setB] = useState(initialB);
  const problem = a && b && a.id === b.id ? "Choose two different funds." : null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (a && b && !problem) router.push(`/research/compare?a=${a.id}&b=${b.id}`);
      }}
      className="space-y-2"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <FundBox label="First fund" picked={a} onPick={setA} />
        <FundBox label="Second fund" picked={b} onPick={setB} />
        <button
          type="submit"
          disabled={!a || !b || Boolean(problem)}
          className="h-12 rounded-full bg-indigo-500 px-6 font-semibold text-[#ffffff] hover:bg-indigo-700 disabled:opacity-40"
        >
          Compare
        </button>
      </div>
      <p className="text-sm text-slate-500" aria-live="polite">
        {problem ?? (!a || !b ? "Type a name and pick the fund from the list, for both boxes." : "")}
      </p>
    </form>
  );
}
