"use client";

import { useState } from "react";
import { Bookmark, Share2 } from "lucide-react";

import { savePortfolio, useSavedPortfolios } from "@/lib/savedPortfolios";

const BUTTON =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-700 bg-[var(--surface-1)] px-5 text-sm font-semibold hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";
const NAME_LENGTH = 40;

/** Keeps the portfolio on this device, or gives out a link to it. The link
 * carries no results: it opens the builder, which works them out. */
export function SaveAndShare({ path, names }: { path: string; names: string[] }) {
  const saved = useSavedPortfolios();
  const [naming, setNaming] = useState<string | null>(null);
  // What was done, for the portfolio as it was then.
  const [done, setDone] = useState({ path: "", note: "" });
  const note = done.path === path ? done.note : "";
  const isSaved = saved?.some((portfolio) => portfolio.path === path) ?? false;

  function startNaming() {
    const taken = new Set(saved?.map(({ name }) => name));
    let n = 1;
    while (taken.has(`My portfolio ${n}`)) n++;
    setNaming(`My portfolio ${n}`);
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    const name = naming?.trim();
    if (!name) return;
    const kept = savePortfolio({ name, path, funds: names });
    setNaming(null);
    setDone({ path, note: kept ? `Saved as “${name}” on this device. Find it under the bookmark at the top.` : "Your browser blocked saving." });
  }

  async function share() {
    const link = window.location.origin + path;
    if (window.matchMedia("(pointer: coarse)").matches && navigator.share) {
      try {
        await navigator.share({ text: `A portfolio of mutual funds to look at: ${link}` });
        return;
      } catch (err) {
        // Closing the share list is not a failure.
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setDone({ path, note: "Link copied. It shows the funds, their shares and the amount you entered." });
    } catch {
      setDone({ path, note: `Your browser did not allow copying. Here is the link: ${link}` });
    }
  }

  return (
    <div className="mt-4">
      {naming === null ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={startNaming} disabled={isSaved} className={`${BUTTON} disabled:hover:border-slate-700`}>
            <Bookmark aria-hidden="true" className={`h-4 w-4 text-indigo-500 ${isSaved ? "fill-current" : ""}`} />
            {isSaved ? "Saved" : "Save"}
          </button>
          <button type="button" onClick={share} className={BUTTON}>
            <Share2 aria-hidden="true" className="h-4 w-4 text-indigo-500" />
            Share link
          </button>
        </div>
      ) : (
        <form onSubmit={save} className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 text-sm font-semibold sm:max-w-xs">
            Name this portfolio
            <input
              autoFocus
              value={naming}
              maxLength={NAME_LENGTH}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setNaming(e.target.value)}
              className="mt-1 h-11 w-full rounded-xl border border-slate-700 bg-[var(--surface-1)] px-3 text-base font-normal focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={!naming.trim()}
            className="h-11 rounded-full bg-indigo-500 px-6 text-sm font-semibold text-[#ffffff] hover:bg-indigo-700 disabled:opacity-40"
          >
            Save
          </button>
          <button type="button" onClick={() => setNaming(null)} className={BUTTON}>
            Cancel
          </button>
          {saved?.some(({ name }) => name === naming.trim()) && (
            <p className="w-full text-sm text-slate-400">This replaces the one you saved with the same name.</p>
          )}
        </form>
      )}
      <p role="status" className="mt-2 break-words text-sm text-slate-400 empty:hidden">
        {note}
      </p>
    </div>
  );
}
