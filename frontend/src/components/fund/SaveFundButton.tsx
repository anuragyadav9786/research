"use client";

import { useState } from "react";
import { Bookmark } from "lucide-react";

import { toggleSavedFund, useSavedFunds, type SavedFund } from "@/lib/savedFunds";

export function SaveFundButton({ fund }: { fund: SavedFund }) {
  const saved = useSavedFunds()?.some((f) => f.id === fund.id) ?? false;
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() => setFailed(!toggleSavedFund(fund))}
      className="inline-flex min-h-10 flex-none items-center gap-2 rounded-full border border-slate-700 px-4 text-sm font-semibold hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
    >
      <Bookmark aria-hidden="true" className={`h-4 w-4 text-indigo-500 ${saved ? "fill-current" : ""}`} />
      {failed ? "Your browser blocked saving" : saved ? "Saved" : "Save fund"}
    </button>
  );
}
