"use client";

import { deviceList } from "@/lib/deviceList";
import { BUILDER } from "@/lib/fundMix";

export interface SavedPortfolio {
  name: string;
  /** The builder's address with this portfolio in it. */
  path: string;
  funds: string[];
}

function isSavedPortfolio(item: unknown): item is SavedPortfolio {
  const saved = item as SavedPortfolio | null;
  return (
    typeof saved?.name === "string" &&
    typeof saved.path === "string" &&
    saved.path.startsWith(`${BUILDER}?`) &&
    Array.isArray(saved.funds) &&
    saved.funds.every((fund) => typeof fund === "string")
  );
}

const list = deviceList("thinkfin-saved-portfolios", isSavedPortfolio);

/** Portfolios this visitor saved, newest first. Null until the page has loaded. */
export const useSavedPortfolios = list.useList;

/** Saves under a name, in place of any other with that name. False if the
 * browser would not keep it. */
export const savePortfolio = (saved: SavedPortfolio): boolean =>
  list.write([saved, ...list.read().filter(({ name }) => name !== saved.name)]);

export const removePortfolio = (name: string): boolean => list.write(list.read().filter((saved) => saved.name !== name));

const DRAFT = "thinkfin-portfolio-draft";

/** The portfolio being built, as the builder's address, so that a fund can be
 * added to it from that fund's own page. */
export function readDraft(): string | null {
  try {
    return localStorage.getItem(DRAFT);
  } catch {
    return null;
  }
}

export function writeDraft(path: string): void {
  try {
    if (path === BUILDER) localStorage.removeItem(DRAFT);
    else localStorage.setItem(DRAFT, path);
  } catch {
    // Storage is switched off: the address bar still has it.
  }
}
