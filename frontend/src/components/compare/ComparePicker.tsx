"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { FundSearchBox, type PickedFund } from "@/components/fund/FundSearchBox";
import { showPageLoad } from "@/components/layout/PageLoadSign";
import { comparePath, MAX_COMPARED } from "@/lib/compareFunds";

const LABELS = ["First fund", "Second fund", "Third fund", "Fourth fund"];

interface Slot {
  key: number;
  fund: PickedFund | null;
}

/** Type-to-search boxes, two to start with and up to MAX_COMPARED. */
export function ComparePicker({ initial }: { initial: PickedFund[] }) {
  const router = useRouter();
  const [slots, setSlots] = useState<Slot[]>(() =>
    Array.from({ length: Math.max(2, initial.length) }, (_, key) => ({ key, fund: initial[key] ?? null })),
  );
  const [nextKey, setNextKey] = useState(MAX_COMPARED);

  const ids = slots.flatMap((slot) => (slot.fund ? [slot.fund.id] : []));
  const complete = ids.length === slots.length;
  const repeated = new Set(ids).size < ids.length;
  const hint = repeated
    ? "Choose a different fund in each box."
    : complete
      ? ""
      : slots.length === 2
        ? "Type a name and pick the fund from the list, for both boxes."
        : "Pick a fund from the list for every box, or remove the empty one.";

  function addBox() {
    setSlots([...slots, { key: nextKey, fund: null }]);
    setNextKey(nextKey + 1);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!complete || repeated) return;
        showPageLoad(comparePath(ids), (e.nativeEvent as SubmitEvent).submitter);
        router.push(comparePath(ids));
      }}
      className="space-y-3"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {slots.map((slot, i) => (
          <div key={slot.key} className="flex min-w-0 items-end gap-2">
            <FundSearchBox
              label={LABELS[i]}
              picked={slot.fund}
              onPick={(fund) => setSlots((now) => now.map((s) => (s.key === slot.key ? { ...s, fund } : s)))}
            />
            {slots.length > 2 && (
              <button
                type="button"
                aria-label={`Remove ${slot.fund?.name ?? LABELS[i].toLowerCase()}`}
                onClick={() => setSlots(slots.filter((s) => s.key !== slot.key))}
                className="h-12 w-11 shrink-0 rounded-full border border-slate-700 text-lg text-slate-400 hover:bg-slate-900"
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={!complete || repeated}
          className="h-12 rounded-full bg-indigo-500 px-6 font-semibold text-[#ffffff] hover:bg-indigo-700 disabled:opacity-40"
        >
          Compare
        </button>
        {slots.length < MAX_COMPARED && (
          <button
            type="button"
            onClick={addBox}
            className="h-12 rounded-full border border-slate-700 px-6 font-semibold hover:bg-slate-900"
          >
            + Add another fund
          </button>
        )}
      </div>
      <p className="text-sm text-slate-500" aria-live="polite">
        {hint}
      </p>
    </form>
  );
}
