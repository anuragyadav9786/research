"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

import type { PickedFund } from "@/components/fund/FundSearchBox";
import { stepShare } from "@/lib/fundMix";
import { plainCategory } from "@/lib/plainCategory";
import type { FundState } from "@/lib/useMixData";
import { FundPicker } from "./FundPicker";

/** Shows what is being typed, and takes it on Enter or when left. */
function ShareBox({ label, value, onSet }: { label: string; value: number; onSet: (share: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== "" && Number(draft) !== value) onSet(Math.min(100, Number(draft)));
    setDraft(null);
  };
  return (
    <span className="flex flex-none items-center gap-1 font-semibold">
      <input
        aria-label={`${label}, in per cent`}
        inputMode="numeric"
        autoComplete="off"
        value={draft ?? value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 3))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
        className="h-11 w-14 rounded-xl border border-slate-700 bg-[var(--surface-1)] px-2 text-right text-base tabular-nums focus:border-indigo-500 focus:outline-none"
      />
      %
    </span>
  );
}

function StepButton({ label, sign, disabled, onClick }: { label: string; sign: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="h-11 w-11 flex-none rounded-full bg-slate-900 text-xl font-bold text-indigo-500 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-40"
    >
      {sign}
    </button>
  );
}

export function FundRow({
  name,
  state,
  share,
  chosen,
  onShare,
  onSwap,
  onRemove,
  onRetry,
}: {
  name: string;
  state: FundState | undefined;
  share: number;
  chosen: number[];
  onShare: (share: number) => void;
  onSwap: (fund: PickedFund) => void;
  onRemove: () => void;
  onRetry: () => void;
}) {
  const [swapping, setSwapping] = useState(false);
  const fund = typeof state === "object" ? state : null;

  if (swapping && fund) {
    return (
      <li className="border-b border-slate-800 py-4">
        <FundPicker
          label={`Instead of ${name}`}
          chosen={chosen}
          sameKindAs={fund.category}
          onCancel={() => setSwapping(false)}
          onPick={(picked) => {
            setSwapping(false);
            onSwap(picked);
          }}
        />
      </li>
    );
  }

  return (
    <li className="border-b border-slate-800 py-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            disabled={!fund}
            onClick={() => setSwapping(true)}
            className="flex max-w-full items-start gap-1.5 rounded-md text-left font-semibold hover:text-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <span>{name}</span>
            {fund && <ChevronDown aria-label="Swap this fund" className="mt-1 h-4 w-4 flex-none text-indigo-500" />}
          </button>
          <p className="text-sm text-slate-400" aria-live="polite">
            {state === "failed" ? (
              <>
                We could not load this fund.{" "}
                <button type="button" onClick={onRetry} className="font-semibold text-indigo-500 underline">
                  Try again
                </button>
              </>
            ) : fund ? (
              (plainCategory(fund.category)?.label ?? fund.category)
            ) : (
              "Getting its past prices…"
            )}
          </p>
        </div>
        <button
          type="button"
          aria-label={`Remove ${name}`}
          onClick={onRemove}
          className="h-11 w-11 flex-none rounded-full text-lg text-slate-400 hover:bg-slate-900"
        >
          ×
        </button>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <StepButton label={`Less ${name}`} sign="−" disabled={share <= 0} onClick={() => onShare(stepShare(share, false))} />
        <ShareBox label={`Share of ${name}`} value={share} onSet={onShare} />
        <StepButton label={`More ${name}`} sign="+" disabled={share >= 100} onClick={() => onShare(stepShare(share, true))} />
        {share === 0 && <span className="ml-1 text-sm text-slate-400">Left out for now</span>}
      </div>
    </li>
  );
}
