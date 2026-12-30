import { formatNumber, formatPct, signColorClass } from "@/lib/format";
import type { ScenarioResult } from "@/types/stressTest";

export function StressTestPanel({ scenarios }: { scenarios: ScenarioResult[] }) {
  return (
    <div className="space-y-3">
      {scenarios.map((s) => (
        <div key={s.scenario_id} className="rounded-lg border border-slate-800 bg-[var(--surface-1)] shadow-sm p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <span className="text-sm font-medium">{s.name}</span>
            {s.available ? (
              <span className={`text-sm font-semibold ${signColorClass(s.estimated_impact_pct)}`}>
                {formatPct(s.estimated_impact_pct)}
              </span>
            ) : (
              <span className="text-sm px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">Not modeled</span>
            )}
          </div>
          <p className="text-sm text-slate-500">{s.description}</p>
          {s.available ? (
            <p className="text-sm text-slate-600 mt-1.5">
              {s.shock_type === "index"
                ? `Based on this fund's beta (${formatNumber(s.exposure_pct, 3)}) to its benchmark.`
                : `Based on ${formatNumber(s.exposure_pct, 1)}% disclosed exposure to this segment.`}
            </p>
          ) : (
            <p className="text-sm text-slate-500 mt-1.5">{s.reason}</p>
          )}
        </div>
      ))}
    </div>
  );
}
