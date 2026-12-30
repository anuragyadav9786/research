"use client";

import { useEffect, useMemo, useState } from "react";

import { loadFundNames, matchFundNames, type FundName, type FundSuggestion } from "@/lib/fundNames";

const SERVER_WAIT_MS = 250;
export const MIN_LETTERS = 2;

/** The fund names, fetched once `wanted` is true. Null until they arrive. */
export function useFundNames(wanted: boolean): FundName[] | null {
  const [names, setNames] = useState<FundName[] | null>(null);
  useEffect(() => {
    if (!wanted || names) return;
    let cancelled = false;
    loadFundNames()
      .then((loaded) => {
        if (!cancelled) setNames(loaded);
      })
      .catch(() => {}); // The server search below still answers.
    return () => {
      cancelled = true;
    };
  }, [wanted, names]);
  return names;
}

/** Matches `query` against the names already in the browser, at once. Asks the
 * server only when that finds nothing (it forgives typing mistakes) or the
 * names have not arrived. `funds` is null while there is no answer. */
export function useFundSuggestions(
  names: FundName[] | null,
  query: string,
  limit: number,
): { funds: FundSuggestion[] | null; loading: boolean } {
  const term = query.trim();
  const [answer, setAnswer] = useState<{ term: string; funds: FundSuggestion[] | null } | null>(null);

  const local = useMemo(
    () => (names && term.length >= MIN_LETTERS ? matchFundNames(names, term, limit) : []),
    [names, term, limit],
  );
  const askServer = term.length >= MIN_LETTERS && local.length === 0;

  useEffect(() => {
    if (!askServer) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      fetch(`/search-suggestions?q=${encodeURIComponent(term)}`)
        .then(async (response) => {
          if (!response.ok) throw new Error("Suggestions unavailable");
          const body: { items: FundSuggestion[] } = await response.json();
          if (!cancelled) setAnswer({ term, funds: body.items });
        })
        .catch(() => {
          if (!cancelled) setAnswer({ term, funds: null });
        });
    }, SERVER_WAIT_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [askServer, term]);

  if (local.length > 0) return { funds: local, loading: false };
  // Never show the matches for something the visitor has since changed.
  if (!askServer || answer?.term !== term) return { funds: null, loading: askServer };
  return { funds: answer.funds, loading: false };
}
