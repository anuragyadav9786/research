"use client";

import { useSyncExternalStore } from "react";

/** A list kept in this browser only. We never see it. */
export function deviceList<T>(key: string, isItem: (item: unknown) => item is T) {
  const changed = `${key}-changed`;
  const none: T[] = [];
  let lastText: string | null = null;
  let lastList = none;

  /** The same list object comes back until the stored text changes, which is
   * what React needs to know that nothing is new. */
  function read(): T[] {
    let text: string | null = null;
    try {
      text = localStorage.getItem(key);
    } catch {
      return none; // Storage is switched off in this browser.
    }
    if (text !== lastText) {
      lastText = text;
      try {
        const stored: unknown = JSON.parse(text ?? "[]");
        lastList = Array.isArray(stored) ? stored.filter(isItem) : none;
      } catch {
        lastList = none;
      }
    }
    return lastList;
  }

  /** False if the browser would not keep it. */
  function write(list: T[]): boolean {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch {
      return false;
    }
    window.dispatchEvent(new Event(changed));
    return true;
  }

  function subscribe(onChange: () => void) {
    // "storage" reports changes made in the visitor's other tabs.
    window.addEventListener("storage", onChange);
    window.addEventListener(changed, onChange);
    return () => {
      window.removeEventListener("storage", onChange);
      window.removeEventListener(changed, onChange);
    };
  }

  /** Null until the page has loaded. */
  const useList = (): T[] | null => useSyncExternalStore<T[] | null>(subscribe, read, () => null);

  return { read, write, useList };
}
