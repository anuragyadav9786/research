"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

import { showPageLoad } from "@/components/layout/PageLoadSign";
import { FUND_CATEGORIES } from "@/lib/constants";
import type { FundSuggestion } from "@/lib/fundNames";
import { MIN_LETTERS, useFundNames, useFundSuggestions } from "@/lib/useFundSuggestions";

const SUGGESTIONS = 8;

interface CompareShortcut {
  kind: "compare";
  fundA: FundSuggestion;
  fundB: FundSuggestion;
}

interface CategoryShortcut {
  kind: "category";
  category: string;
}

type Shortcut = CompareShortcut | CategoryShortcut;

/** The two sides of "PPFAS vs Quant", or null for any other search. */
function splitCompare(query: string): [string, string] | null {
  const [a, b] = query.split(/ vs /i, 2).map((side) => side.trim());
  return a && b ? [a, b] : null;
}

function resolveCategoryShortcut(query: string): CategoryShortcut | null {
  const match = FUND_CATEGORIES.find((c) => c.toLowerCase() === query.trim().toLowerCase());
  return match ? { kind: "category", category: match } : null;
}

/** Global fund search, opened with Cmd/Ctrl+K from anywhere in the app.
 * Finds funds the way every other search box on this site does. Also resolves two
 * shortcuts above the plain fund results: "X vs Y" jumps straight to a
 * head-to-head compare, and an exact category name jumps to that filtered
 * list — both just open routes/params that already
 * exist (research/compare's ?a=&b=, /research's ?category=). */
export function OmniSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const names = useFundNames(open);
  const category = resolveCategoryShortcut(query);
  const sides = category ? null : splitCompare(query);
  const matches = useFundSuggestions(names, category || sides ? "" : query, SUGGESTIONS);
  const sideA = useFundSuggestions(names, sides?.[0] ?? "", 1);
  const sideB = useFundSuggestions(names, sides?.[1] ?? "", 1);

  const fundA = sideA.funds?.[0];
  const fundB = sideB.funds?.[0];
  const shortcut: Shortcut | null = category ?? (fundA && fundB ? { kind: "compare", fundA, fundB } : null);
  const loading = matches.loading || sideA.loading || sideB.loading;
  const results = matches.funds ?? [];

  function go(href: string) {
    setOpen(false);
    showPageLoad(href);
    router.push(href);
  }

  function goToFund(fund: FundSuggestion) {
    go(`/research/${fund.id}`);
  }

  function goToShortcut(s: Shortcut) {
    if (s.kind === "compare") {
      go(`/research/compare?a=${s.fundA.id}&b=${s.fundB.id}`);
    } else {
      go(`/research?category=${encodeURIComponent(s.category)}`);
    }
  }

  function onInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (shortcut) {
      if (e.key === "Enter") goToShortcut(shortcut);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && results[activeIndex]) {
      goToFund(results[activeIndex]);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-2)]/60 px-2.5 py-1.5 sm:px-3 text-sm text-white/75 hover:border-[var(--border-hover)] hover:text-white/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--canvas)]"
      >
        <Search aria-hidden="true" className="h-3.5 w-3.5 flex-shrink-0" />
        {/* Always in the accessible tree (just visually hidden below sm:) so
         * the button's accessible name always matches its visible label —
         * an aria-label here previously fell out of sync with what desktop
         * users could actually see ("Search funds…" plus a "⌘K" hint),
         * which axe flags as a name/label mismatch. */}
        <span className="sr-only sm:not-sr-only sm:inline">Search funds…</span>
        <kbd
          aria-hidden="true"
          className="hidden sm:inline-flex items-center rounded border border-[var(--border-subtle)] bg-[var(--surface-1)] px-1.5 py-0.5 text-[10px] font-mono text-white/70"
        >
          ⌘K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-24 px-4"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Search funds"
            className="w-full max-w-xl rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
              <Search className="h-4 w-4 text-white/70 flex-shrink-0" />
              <input
                id="omni-search-input"
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder="Search funds, or try &ldquo;PPFAS vs Quant&rdquo;, &ldquo;Flexi Cap&rdquo;…"
                className="flex-1 bg-transparent text-sm text-white placeholder:text-white/70 focus:outline-none"
              />
              <kbd className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-mono text-white/70">
                Esc
              </kbd>
            </div>
            <div className="max-h-80 overflow-y-auto py-2">
              {loading && <p className="px-4 py-3 text-sm text-white/70">Searching…</p>}

              {!loading && shortcut?.kind === "compare" && (
                <button
                  type="button"
                  onClick={() => goToShortcut(shortcut)}
                  className="flex w-full flex-col items-start gap-0.5 px-4 py-2.5 text-left bg-blue-500/10 focus-visible:outline-none focus-visible:bg-blue-500/15"
                >
                  <span className="text-sm font-medium text-white">
                    Compare {shortcut.fundA.scheme_name} vs {shortcut.fundB.scheme_name} →
                  </span>
                  <span className="text-xs text-white/70">Head-to-head comparison</span>
                </button>
              )}

              {!loading && shortcut?.kind === "category" && (
                <button
                  type="button"
                  onClick={() => goToShortcut(shortcut)}
                  className="flex w-full flex-col items-start gap-0.5 px-4 py-2.5 text-left bg-blue-500/10 focus-visible:outline-none focus-visible:bg-blue-500/15"
                >
                  <span className="text-sm font-medium text-white">Browse {shortcut.category} funds →</span>
                  <span className="text-xs text-white/70">Category filter</span>
                </button>
              )}

              {!loading && !shortcut && query.trim().length >= MIN_LETTERS && results.length === 0 && (
                <p className="px-4 py-3 text-sm text-white/70">No funds found for &ldquo;{query}&rdquo;.</p>
              )}
              {!loading &&
                !shortcut &&
                results.map((fund, i) => (
                  <button
                    key={fund.id}
                    type="button"
                    onClick={() => goToFund(fund)}
                    onMouseEnter={() => setActiveIndex(i)}
                    className={`flex w-full flex-col items-start px-4 py-2 text-left focus-visible:outline-none focus-visible:bg-[var(--surface-2)] ${
                      i === activeIndex ? "bg-[var(--surface-2)]" : ""
                    }`}
                  >
                    <span className="text-sm text-white">{fund.scheme_name}</span>
                    <span className="text-xs text-white/70">
                      {fund.amc_name} · {fund.category}
                    </span>
                  </button>
                ))}
              {!loading && !shortcut && query.trim().length < MIN_LETTERS && (
                <p className="px-4 py-3 text-sm text-white/70">Start typing to search funds…</p>
              )}
            </div>
            <div className="flex items-center justify-end gap-1 border-t border-[var(--border-subtle)] px-4 py-2 text-[11px] text-white/70">
              <span>Press</span>
              <kbd className="rounded border border-[var(--border-subtle)] px-1 py-0.5 font-mono">Enter ↵</kbd>
              <span>to open</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
