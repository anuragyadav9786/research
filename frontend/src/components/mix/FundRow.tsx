"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

import type { PickedFund } from "@/components/fund/FundSearchBox";
import { plainCategory } from "@/lib/plainCategory";
import type { FundState } from "@/lib/useMixData";
import { FundPicker } from "./FundPicker";

/** Shows what is being typed, and takes it on Enter or when left. */
function ShareBox({ label, value, onSet }: { label: string; value: number; onSet: (share: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== "" && Number(draft) !== value) onSet(Number(draft));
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

export function FundRow({
  name,
  state,
  share,
  room,
  only,
  last,
  chosen,
  onSlide,
  onSlideEnd,
  onType,
  onSwap,
  onRemove,
  onRetry,
}: {
  name: string;
  state: FundState | undefined;
  share: number;
  /** The most this fund can take, or null when nothing above limits it. */
  room: number | null;
  only: boolean;
  last: boolean;
  chosen: number[];
  onSlide: (share: number) => void;
  onSlideEnd: () => void;
  onType: (share: number) => void;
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
              (plainCategory(fund.category)?.label ?? fund.category) + (room !== null ? `, up to ${room}%` : "")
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
      {last ? (
        <p className="mt-1 flex min-h-11 items-center justify-between gap-3 text-sm">
          <span className="text-slate-400">
            {only ? "All your money" : share > 0 ? "Takes what is left" : "Lower a fund above to give this one a share"}
          </span>
          <b className="text-base tabular-nums">{share}%</b>
        </p>
      ) : (
        <div className="mt-1 flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={100}
            value={share}
            aria-label={`Share of ${name}`}
            aria-valuetext={`${share}%`}
            onChange={(e) => onSlide(Number(e.target.value))}
            onPointerUp={onSlideEnd}
            onTouchEnd={onSlideEnd}
            onKeyUp={onSlideEnd}
            onBlur={onSlideEnd}
            className="h-11 min-w-0 flex-1 cursor-pointer rounded-md accent-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          />
          <ShareBox label={`Share of ${name}`} value={share} onSet={onType} />
        </div>
      )}
    </li>
  );
}
