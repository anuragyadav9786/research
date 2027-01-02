"use client";

import { ChevronDown } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useOptimistic, useTransition } from "react";

import { showPageLoad } from "@/components/layout/PageLoadSign";
import { EXAMPLE_AMOUNT } from "@/lib/constants";
import { formatRupees } from "@/lib/format";
import { MAX_FEES, MIN_GROWTHS } from "@/lib/fundFilters";

/** Narrows the fund list by past growth and yearly fee, on top of whatever
 * else is picked. */
export function FigureFilters({ minGrowth, maxFee }: { minGrowth?: number; maxFee?: number }) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  // Shows a pick at once, while the list is still loading.
  const [picked, setPicked] = useOptimistic({ growth: String(minGrowth ?? ""), fee: String(maxFee ?? "") });

  function pick(name: "growth" | "fee", value: string, element: Element) {
    const next = { ...picked, [name]: value };
    const qs = new URLSearchParams(params);
    for (const [key, figure] of Object.entries(next)) {
      if (figure) qs.set(key, figure);
      else qs.delete(key);
    }
    qs.delete("page");
    const href = qs.size ? `/research?${qs}` : "/research";
    showPageLoad(href, element);
    startTransition(() => {
      setPicked(next);
      router.push(href, { scroll: false });
    });
  }

  return (
    <div className="space-y-2" aria-busy={pending}>
      <div className="grid grid-cols-2 gap-3">
        <Picker
          label="Yearly growth, 3 years"
          value={picked.growth}
          onPick={(value, element) => pick("growth", value, element)}
          options={MIN_GROWTHS.map((pct) => [String(pct), `${pct}% or more`])}
        />
        <Picker
          label={`Yearly cost on ${formatRupees(EXAMPLE_AMOUNT)}`}
          value={picked.fee}
          onPick={(value, element) => pick("fee", value, element)}
          options={MAX_FEES.map((pct) => [String(pct), `${formatRupees((EXAMPLE_AMOUNT * pct) / 100)} or less`])}
        />
      </div>
      {(picked.growth || picked.fee) && (
        <p className="text-sm text-slate-500">
          {picked.growth
            ? "Funds without these figures are left out, such as those less than 3 years old."
            : "Funds whose cost we do not have are left out."}
        </p>
      )}
    </div>
  );
}

function Picker({
  label,
  value,
  onPick,
  options,
}: {
  label: string;
  value: string;
  onPick: (value: string, element: Element) => void;
  options: [string, string][];
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm text-slate-400">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onPick(e.target.value, e.target)}
          className={`h-12 w-full cursor-pointer appearance-none truncate rounded-2xl border bg-[var(--surface-1)] pl-4 pr-9 text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
            value ? "border-indigo-500 font-semibold text-indigo-500" : "border-slate-800 text-slate-300 hover:border-slate-700"
          }`}
        >
          <option value="">Any</option>
          {options.map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-3.5 size-5 text-slate-400" />
      </div>
    </div>
  );
}
