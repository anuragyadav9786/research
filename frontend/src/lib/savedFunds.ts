"use client";

import { useSyncExternalStore } from "react";

export interface SavedFund {
  id: number;
  name: string;
  category: string;
}

const KEY = "thinkfin-saved-funds";
const CHANGED = "thinkfin-saved-funds-changed";
const NONE: SavedFund[] = [];

let lastText: string | null = null;
let lastList = NONE;

function isSavedFund(item: unknown): item is SavedFund {
  const fund = item as SavedFund | null;
  return typeof fund?.id === "number" && typeof fund.name === "string" && typeof fund.category === "string";
}

/** The same list object comes back until the stored text changes, which is
 * what React needs to know that nothing is new. */
function read(): SavedFund[] {
  let text: string | null = null;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    return NONE; // Storage is switched off in this browser.
  }
  if (text !== lastText) {
    lastText = text;
    try {
      const stored: unknown = JSON.parse(text ?? "[]");
      lastList = Array.isArray(stored) ? stored.filter(isSavedFund) : NONE;
    } catch {
      lastList = NONE;
    }
  }
  return lastList;
}

function subscribe(onChange: () => void) {
  // "storage" reports changes made in the visitor's other tabs.
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

/** Funds this visitor saved, newest first. Null until the page has loaded. */
export function useSavedFunds(): SavedFund[] | null {
  return useSyncExternalStore<SavedFund[] | null>(subscribe, read, () => null);
}

/** Saves the fund, or takes it out if it is there. False if the browser
 * would not keep it. */
export function toggleSavedFund(fund: SavedFund): boolean {
  const now = read();
  const without = now.filter((f) => f.id !== fund.id);
  try {
    localStorage.setItem(KEY, JSON.stringify(without.length < now.length ? without : [fund, ...now]));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(CHANGED));
  return true;
}
