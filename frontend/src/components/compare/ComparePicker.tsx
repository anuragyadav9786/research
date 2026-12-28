"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { FundSearchBox, type PickedFund } from "@/components/fund/FundSearchBox";

export type { PickedFund };

/** Two type-to-search boxes, in place of two drop-downs listing every fund. */
export function ComparePicker({ initialA, initialB }: { initialA: PickedFund | null; initialB: PickedFund | null }) {
  const router = useRouter();
  const [a, setA] = useState(initialA);
  const [b, setB] = useState(initialB);
  const problem = a && b && a.id === b.id ? "Choose two different funds." : null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (a && b && !problem) router.push(`/research/compare?a=${a.id}&b=${b.id}`);
      }}
      className="space-y-2"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <FundSearchBox label="First fund" picked={a} onPick={setA} />
        <FundSearchBox label="Second fund" picked={b} onPick={setB} />
        <button
          type="submit"
          disabled={!a || !b || Boolean(problem)}
          className="h-12 rounded-full bg-indigo-500 px-6 font-semibold text-[#ffffff] hover:bg-indigo-700 disabled:opacity-40"
        >
          Compare
        </button>
      </div>
      <p className="text-sm text-slate-500" aria-live="polite">
        {problem ?? (!a || !b ? "Type a name and pick the fund from the list, for both boxes." : "")}
      </p>
    </form>
  );
}
