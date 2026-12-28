"use client";

import { useState } from "react";

import { CasCompareTool } from "@/components/portfolio/CasCompareTool";
import { DetailedStatement } from "@/components/portfolio/DetailedStatement";
import { EMPTY_MIX, PortfolioAnalysisForm, type MixRow } from "@/components/portfolio/PortfolioAnalysisForm";
import { SimpleStatement } from "@/components/portfolio/SimpleStatement";
import { StatementUpload } from "@/components/portfolio/StatementUpload";
import type { ViewMode } from "@/lib/viewMode";
import type { CASParseResponse } from "@/types/cas";

const MAX_MIX_ROWS = 10;

/** The statement's largest funds, as a starting point for trying a mix. */
function mixFrom(result: CASParseResponse | null): MixRow[] {
  const top = [...(result?.matched_holdings ?? [])].sort((a, b) => b.market_value - a.market_value).slice(0, MAX_MIX_ROWS);
  if (top.length < 2) return EMPTY_MIX;
  const total = top.reduce((sum, h) => sum + h.market_value, 0);
  return top.map((h, i) => ({
    key: i,
    fund: { id: h.fund_id, name: h.scheme_name },
    weightPct: total > 0 ? ((h.market_value / total) * 100).toFixed(1) : "0",
  }));
}

/** Holds the statement result, so switching views keeps it on screen. */
export function PortfolioHome({ view }: { view: ViewMode }) {
  const [result, setResult] = useState<CASParseResponse | null>(null);
  const [upload, setUpload] = useState(0);
  const detailed = view === "detailed";

  return (
    <div className="space-y-6">
      <StatementUpload
        onResult={(next) => {
          setResult(next);
          setUpload((n) => n + 1);
        }}
      />

      {result && (detailed ? <DetailedStatement result={result} /> : <SimpleStatement result={result} />)}

      <div className={detailed ? "space-y-6 border-t border-slate-800 pt-6" : "hidden"}>
        <CasCompareTool />
        <section className="space-y-3">
          <h2 className="text-sm font-medium">Try a mix of funds</h2>
          <p className="text-xs text-slate-500">
            Pick 2 to {MAX_MIX_ROWS} funds and a share for each, to see what they hold together.
          </p>
          <PortfolioAnalysisForm key={upload} initialRows={mixFrom(result)} />
        </section>
      </div>
    </div>
  );
}
