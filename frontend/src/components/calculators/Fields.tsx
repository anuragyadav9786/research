"use client";

import { useId, useState } from "react";

import { formatSpokenRupees } from "@/lib/format";

export function AmountField({
  label,
  value,
  onChange,
  presets,
  max,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  presets?: number[];
  max: number;
}) {
  const id = useId();
  // While typing, the field shows exactly what was typed, so the cursor never
  // jumps. The commas come back when the field is left.
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <div>
      <label htmlFor={id} className="block font-semibold">
        {label}
      </label>
      <div className="mt-2 flex h-14 items-center gap-1.5 rounded-2xl border-2 border-slate-800 bg-[var(--surface-1)] px-4 text-xl font-semibold focus-within:border-indigo-500">
        <span aria-hidden="true" className="text-slate-400">
          ₹
        </span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={draft ?? value.toLocaleString("en-IN")}
          onBlur={() => setDraft(null)}
          onChange={(e) => {
            setDraft(e.target.value);
            onChange(Math.min(max, Number(e.target.value.split(".")[0].replace(/\D/g, ""))));
          }}
          className="min-w-0 flex-1 bg-transparent tabular-nums focus:outline-none"
        />
        {value >= 1e5 && (
          <span className="flex-none text-sm font-normal text-slate-400">{formatSpokenRupees(value)}</span>
        )}
      </div>
      {presets && (
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`Quick amounts: ${label}`}>
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={value === preset}
              onClick={() => onChange(preset)}
              className={`min-h-10 rounded-full border px-3.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                value === preset
                  ? "border-indigo-500 bg-indigo-500 font-semibold text-[#ffffff]"
                  : "border-slate-800 text-slate-300 hover:border-slate-700"
              }`}
            >
              {formatSpokenRupees(preset)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function SliderField({
  label,
  hint,
  value,
  onChange,
  min,
  max,
  step = 1,
  format,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  format: (value: number) => string;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <span className="flex-none text-lg font-semibold tabular-nums text-indigo-500">{format(value)}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-10 w-full cursor-pointer rounded-md accent-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      />
      <div aria-hidden="true" className="-mt-1.5 flex justify-between text-xs text-slate-500">
        <span>{format(min)}</span>
        <span>{format(max)}</span>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-slate-400">
          {hint}
        </p>
      )}
    </div>
  );
}
