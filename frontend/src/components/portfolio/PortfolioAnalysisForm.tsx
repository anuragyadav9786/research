"use client";

import { useState } from "react";

import { Busy } from "@/components/layout/Busy";
import { analysePortfolio, ApiError } from "@/lib/api";
import { FundSearchBox, type PickedFund } from "@/components/fund/FundSearchBox";
import { PortfolioAnalysisResult } from "@/components/portfolio/PortfolioAnalysisResult";
import type { PortfolioAnalysisResponse } from "@/types/portfolioAnalysis";

const MIN_ROWS = 2;
const MAX_ROWS = 10;

export interface MixRow {
  fund: PickedFund | null;
  weightPct: string;
  /** Stays with the row when others are removed, so its search box does too. */
  key: number;
}

export const EMPTY_MIX: MixRow[] = [
  { key: 0, fund: null, weightPct: "50" },
  { key: 1, fund: null, weightPct: "50" },
];

export function PortfolioAnalysisForm({ initialRows }: { initialRows: MixRow[] }) {
  const [rows, setRows] = useState<MixRow[]>(initialRows);
  const [result, setResult] = useState<PortfolioAnalysisResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const totalWeight = rows.reduce((sum, r) => sum + (Number(r.weightPct) || 0), 0);

  function updateRow(index: number, patch: Partial<MixRow>) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  function addRow() {
    if (rows.length >= MAX_ROWS) return;
    setRows((prev) => [...prev, { key: Math.max(...prev.map((r) => r.key)) + 1, fund: null, weightPct: "" }]);
  }

  function removeRow(index: number) {
    if (rows.length <= MIN_ROWS) return;
    setRows((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const fundIds = rows.map((r) => r.fund?.id);
    if (fundIds.some((id) => !id)) {
      setError("Pick a fund from the list for every row.");
      return;
    }
    if (new Set(fundIds).size !== fundIds.length) {
      setError("Each fund can only appear once in the portfolio.");
      return;
    }
    if (Math.abs(totalWeight - 100) > 0.5) {
      setError(`Weights must sum to 100% (currently ${totalWeight.toFixed(1)}%).`);
      return;
    }

    setLoading(true);
    try {
      const holdings = rows.map((r) => ({ fund_id: r.fund!.id, weight_pct: Number(r.weightPct) }));
      const data = await analysePortfolio(holdings);
      setResult(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not analyse this portfolio.");
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-3">
        {rows.map((row, i) => (
          <div key={row.key} className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-[240px] flex-1">
              <FundSearchBox label={`Fund ${i + 1}`} picked={row.fund} onPick={(fund) => updateRow(i, { fund })} />
            </div>
            <div className="flex h-12 items-center gap-1.5">
              <input
                type="number"
                aria-label={`Share of fund ${i + 1}`}
                min={0}
                max={100}
                step={0.1}
                value={row.weightPct}
                onChange={(e) => updateRow(i, { weightPct: e.target.value })}
                className="w-24 rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-sm"
              />
              <span className="text-sm text-slate-500">%</span>
            </div>
            <button
              type="button"
              onClick={() => removeRow(i)}
              disabled={rows.length <= MIN_ROWS}
              className="h-12 text-sm text-slate-500 hover:text-rose-400 disabled:opacity-30 disabled:hover:text-slate-500"
            >
              Remove
            </button>
          </div>
        ))}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={addRow}
            disabled={rows.length >= MAX_ROWS}
            className="text-sm rounded-md border border-slate-800 px-3 py-1.5 text-slate-400 hover:text-slate-100 disabled:opacity-30"
          >
            + Add fund
          </button>
          <span className={`text-sm ${Math.abs(totalWeight - 100) > 0.5 ? "text-amber-400" : "text-slate-500"}`}>
            Total: {totalWeight.toFixed(1)}%
          </span>
          <button
            type="submit"
            disabled={loading}
            aria-busy={loading}
            className="ml-auto rounded-md border border-indigo-500 bg-indigo-500 px-4 py-2 text-sm font-medium text-[#ffffff] hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? <Busy>Analysing…</Busy> : "Analyse Portfolio"}
          </button>
        </div>
      </form>

      {error && <p className="text-sm text-rose-400">{error}</p>}

      {result && (
        <div className="border-t border-slate-900 pt-6">
          <PortfolioAnalysisResult result={result} />
        </div>
      )}
    </div>
  );
}
