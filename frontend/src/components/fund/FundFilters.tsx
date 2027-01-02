"use client";

import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useOptimistic, useState, useTransition } from "react";

import { showPageLoad } from "@/components/layout/PageLoadSign";
import { EXAMPLE_AMOUNT } from "@/lib/constants";
import { formatRupees } from "@/lib/format";
import { MAX_FEES, MIN_GROWTHS } from "@/lib/fundFilters";
import { categoryChip, plainCategory, plainGroup } from "@/lib/plainCategory";
import type { CategoryGroup } from "@/types/fund";

/** A kind of fund is a group ("Equity") or one part of it ("Equity", "Large
 * Cap"). JSON keeps the two apart in a menu's single value. */
const kindValue = (group: string, sub?: string) => JSON.stringify(sub ? [group, sub] : [group]);

interface Picked {
  group?: string;
  sub?: string;
  /** An official category name, from a link in the top search box. */
  category?: string;
  sort?: string;
  growth?: string;
  fee?: string;
}

/** Everything that narrows or orders the fund list. The two menus most people
 * need are always there; the figures wait behind a button. */
export function FundFilters({ groups, current, searching }: { groups: CategoryGroup[]; current: Picked; searching: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  // Shows a pick at once, while the list is still loading.
  const [picked, setPicked] = useOptimistic(current);
  const figures = [picked.growth, picked.fee].filter(Boolean).length;
  const [open, setOpen] = useState(figures > 0);
  const panel = useId();

  function pick(change: Picked, element: Element) {
    const next = { ...picked, ...change };
    const qs = new URLSearchParams(params);
    for (const key of ["group", "sub", "category", "sort", "growth", "fee"] as const) {
      const value = next[key];
      if (value) qs.set(key, value);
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

  function pickKind(value: string, element: Element) {
    const [group, sub] = value ? (JSON.parse(value) as string[]) : [];
    pick({ group, sub, category: undefined }, element);
  }

  return (
    <div className="space-y-3" aria-busy={pending}>
      <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto]">
        <div className="max-sm:col-span-2">
          <Picker label="Kind of fund" value={picked.group ? kindValue(picked.group, picked.sub) : (picked.category ?? "")} onPick={pickKind}>
            <option value="">All kinds</option>
            {picked.category && !picked.group && (
              <option value={picked.category}>{plainCategory(picked.category)?.label ?? picked.category}</option>
            )}
            {groups.map(({ group, sub_categories }) => (
              <optgroup key={group} label={plainGroup(group)}>
                <option value={kindValue(group)}>{plainGroup(group)}: all</option>
                {sub_categories.length > 1 &&
                  sub_categories.map(({ name }) => (
                    <option key={name} value={kindValue(group, name)}>
                      {categoryChip(group, name)}
                    </option>
                  ))}
              </optgroup>
            ))}
          </Picker>
        </div>
        <Picker label="Sort by" value={picked.sort ?? ""} onPick={(sort, element) => pick({ sort }, element)}>
          <option value="">{searching ? "Best match" : "Name"}</option>
          <option value="growth">Highest past growth</option>
          <option value="fee">Lowest cost</option>
        </Picker>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => setOpen(!open)}
          className={`flex h-12 items-center justify-center gap-2 rounded-2xl border bg-[var(--surface-1)] px-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
            figures ? "border-indigo-500 font-semibold text-indigo-500" : "border-slate-800 text-slate-300 hover:border-slate-700"
          }`}
        >
          <SlidersHorizontal aria-hidden="true" className="size-4" />
          Filters{figures > 0 && ` (${figures})`}
        </button>
      </div>

      <div id={panel} hidden={!open} className="space-y-2 rounded-2xl bg-slate-900 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Picker label="Growth a year, last 3 years" value={picked.growth ?? ""} onPick={(growth, element) => pick({ growth }, element)}>
            <option value="">Any</option>
            {MIN_GROWTHS.map((pct) => (
              <option key={pct} value={pct}>{pct}% or more</option>
            ))}
          </Picker>
          <Picker label={`Yearly cost on ${formatRupees(EXAMPLE_AMOUNT)}`} value={picked.fee ?? ""} onPick={(fee, element) => pick({ fee }, element)}>
            <option value="">Any</option>
            {MAX_FEES.map((pct) => (
              <option key={pct} value={pct}>{formatRupees((EXAMPLE_AMOUNT * pct) / 100)} or less</option>
            ))}
          </Picker>
        </div>
        {figures > 0 && (
          <p className="text-sm text-slate-400">
            {picked.growth
              ? "Funds without these figures are left out, such as those less than 3 years old."
              : "Funds whose cost we do not have are left out."}
          </p>
        )}
      </div>
    </div>
  );
}

function Picker({
  label,
  value,
  onPick,
  children,
}: {
  label: string;
  value: string;
  onPick: (value: string, element: Element) => void;
  children: React.ReactNode;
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
          {children}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-3.5 size-5 text-slate-400" />
      </div>
    </div>
  );
}
