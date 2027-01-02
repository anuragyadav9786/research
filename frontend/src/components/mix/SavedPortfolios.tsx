"use client";

import { removePortfolio, useSavedPortfolios } from "@/lib/savedPortfolios";

export function SavedPortfolios() {
  const saved = useSavedPortfolios();
  return (
    <ul className="space-y-3">
      {saved?.map(({ name, path, funds }) => (
        <li key={name} className="flex items-center gap-4 rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-4 shadow-sm">
          {/* A plain link: from the builder itself, this has to open the page afresh. */}
          <a href={path} className="min-w-0 flex-1 rounded-sm hover:text-indigo-500">
            <span className="block break-words font-semibold">{name}</span>
            <span className="block text-sm text-slate-400">{funds.join(", ")}</span>
          </a>
          <button
            type="button"
            aria-label={`Remove ${name}`}
            onClick={() => removePortfolio(name)}
            className="min-h-10 flex-none rounded-full px-3 text-sm text-slate-400 underline underline-offset-4 hover:text-slate-200"
          >
            Remove
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The same under a heading, and nothing at all when there are none. */
export function SavedPortfoliosSection({ title }: { title: string }) {
  const saved = useSavedPortfolios();
  if (!saved?.length) return null;
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      <SavedPortfolios />
    </section>
  );
}
