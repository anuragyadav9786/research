"use client";

import { deviceList } from "@/lib/deviceList";

export interface SavedFund {
  id: number;
  name: string;
  category: string;
}

function isSavedFund(item: unknown): item is SavedFund {
  const fund = item as SavedFund | null;
  return typeof fund?.id === "number" && typeof fund.name === "string" && typeof fund.category === "string";
}

const list = deviceList("thinkfin-saved-funds", isSavedFund);

/** Funds this visitor saved, newest first. Null until the page has loaded. */
export const useSavedFunds = list.useList;

/** Saves the fund, or takes it out if it is there. False if the browser
 * would not keep it. */
export function toggleSavedFund(fund: SavedFund): boolean {
  const now = list.read();
  const without = now.filter((f) => f.id !== fund.id);
  return list.write(without.length < now.length ? without : [fund, ...now]);
}
