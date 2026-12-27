"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";

import { plainCategory } from "@/lib/plainCategory";
import type { FundSummary } from "@/types/fund";

const DEBOUNCE_MS = 250;
const MIN_LETTERS = 2;

/** The landing page's search box. It is a plain form that lands on the
 * fund list, so Enter works even before scripts load or if suggestions
 * cannot be fetched; matching funds appear underneath while typing. */
export function HomeSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ query: string; funds: FundSummary[] } | null>(null);
  const term = query.trim();

  useEffect(() => {
    if (term.length < MIN_LETTERS) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      fetch(`/search-suggestions?q=${encodeURIComponent(term)}`)
        .then(async (response) => {
          if (!response.ok) throw new Error("Suggestions unavailable");
          const r: { items: FundSummary[] } = await response.json();
          if (!cancelled) setResults({ query: term, funds: r.items });
        })
        .catch(() => {
          if (!cancelled) setResults(null);
        });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [term]);

  // Never show the matches for something the visitor has since changed.
  const funds = results && results.query === term ? results.funds : null;

  return (
    <div className="w-full max-w-2xl space-y-2">
      <form
        action="/research"
        role="search"
        className="flex h-16 items-center gap-2 rounded-full border-2 border-indigo-500 bg-[var(--surface-1)] pl-6 pr-2 shadow-[0_12px_32px_rgba(15,110,106,0.16)] focus-within:ring-4 focus-within:ring-indigo-500/20"
      >
        <input
          type="search"
          name="search"
          required
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search for a fund by name"
          placeholder="Type a fund name…"
          className="min-w-0 flex-1 bg-transparent text-base focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Search"
          className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-indigo-500 text-[#ffffff] hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
        >
          <Search aria-hidden="true" className="h-5 w-5" />
        </button>
      </form>

      {funds && (
        <ul
          aria-label="Matching funds"
          className="overflow-hidden rounded-2xl border border-slate-800 bg-[var(--surface-1)] text-left shadow-lg"
        >
          {funds.length === 0 && (
            <li className="px-5 py-3 text-sm text-slate-400">No fund found. Try fewer words, such as the fund house name.</li>
          )}
          {funds.map((fund) => (
            <li key={fund.id} className="border-b border-slate-800 last:border-0">
              <Link href={`/research/${fund.id}`} className="block px-5 py-3 hover:bg-slate-900 focus-visible:bg-slate-900">
                <span className="block text-sm font-semibold">{fund.scheme_name}</span>
                <span className="block text-xs text-slate-500">{plainCategory(fund.category)?.label ?? fund.category}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
