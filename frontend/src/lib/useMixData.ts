"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { toSeries, type Series } from "@/lib/fundMix";
import type { MixFund, MonthlyPrices } from "@/types/fundMix";

export type FundState = "loading" | "failed" | MixFund;

async function getJson<T>(id: number | "index"): Promise<T> {
  const response = await fetch(`/mix-data/${id}`);
  if (!response.ok) throw new Error("Not available");
  return response.json();
}

async function loadFund(id: number): Promise<MixFund> {
  const fund = await getJson<MixFund>(id);
  if (!fund.history_pending) return fund;
  // Nobody has opened this fund before, so its past prices come first.
  const loaded = await fetch(`/load-history/${id}`, { method: "POST" });
  if (!loaded.ok) throw new Error("Past prices not available");
  return getJson<MixFund>(id);
}

/** Loads each chosen fund once per visit, one after another: the backend is
 * small, and a new fund's past prices take it some time. */
export function useMixData(ids: number[]) {
  const [funds, setFunds] = useState<Record<number, FundState>>({});
  const [index, setIndex] = useState<{ starts: Series | null; ends: Series | null }>({ starts: null, ends: null });
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const asked = useRef(new Set<number | "index">());

  const load = useCallback((id: number) => {
    asked.current.add(id);
    setFunds((now) => ({ ...now, [id]: "loading" }));
    queue.current = queue.current
      .then(() => loadFund(id))
      .then((fund) => setFunds((now) => ({ ...now, [id]: fund })))
      .catch(() => setFunds((now) => ({ ...now, [id]: "failed" })));
  }, []);

  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    for (const id of key.split(",").map(Number)) if (!asked.current.has(id)) load(id);
    if (asked.current.has("index")) return;
    asked.current.add("index");
    queue.current = queue.current
      .then(() => getJson<MonthlyPrices>("index"))
      .then((data) => setIndex({ starts: toSeries(data), ends: toSeries(data.month_ends) }))
      .catch(() => asked.current.delete("index")); // Tried again with the next fund.
  }, [key, load]);

  return { funds, index: index.starts, indexEnds: index.ends, retry: load };
}
