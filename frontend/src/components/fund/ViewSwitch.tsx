"use client";

import Link from "next/link";

import { VIEW_COOKIE, type ViewMode } from "@/lib/viewMode";

const OPTIONS: [ViewMode, string][] = [
  ["simple", "Simple"],
  ["detailed", "Detailed"],
];

/** The choice is kept in a cookie so the server can render the right view
 * straight away — no login, and nothing flashes on load. */
function remember(view: ViewMode) {
  document.cookie = `${VIEW_COOKIE}=${view}; path=/; max-age=31536000; samesite=lax`;
}

/** `path` is the page being switched; it may already carry a query. */
export function ViewSwitch({ path, view }: { path: string; view: ViewMode }) {
  return (
    <nav aria-label="Page view" className="inline-flex rounded-full bg-slate-800 p-1 text-sm">
      {OPTIONS.map(([key, label]) => (
        <Link
          key={key}
          href={`${path}${path.includes("?") ? "&" : "?"}view=${key}`}
          onClick={() => remember(key)}
          aria-current={key === view ? "page" : undefined}
          className={`rounded-full px-4 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
            key === view ? "bg-[var(--surface-1)] font-semibold text-indigo-500 shadow-sm" : "text-slate-400"
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
