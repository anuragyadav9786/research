import { AllocationBar } from "@/components/fund/AllocationBar";
import { HoldingsTable } from "@/components/fund/HoldingsTable";
import { StatCard } from "@/components/fund/StatCard";
import { formatDate, formatNumber } from "@/lib/format";
import type { PortfolioResponse } from "@/types/portfolio";

const HHI_LABELS: Record<string, string> = {
  diversified: "Diversified",
  moderate_concentration: "Moderate Concentration",
  high_concentration: "High Concentration",
};

export function PortfolioSection({ portfolio }: { portfolio: PortfolioResponse }) {
  return (
    <section id="portfolio-impact" className="scroll-mt-28">
      <h2 className="text-xl font-semibold mb-3">What the fund holds</h2>
      {portfolio.available ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-500">
            Holdings as of {formatDate(portfolio.as_of_date)} · Source: {portfolio.source_name ?? "unknown"}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="Holdings disclosed" value={String(portfolio.total_holdings)} />
            <StatCard
              label="Top 5 weight"
              value={portfolio.top5_weight_pct !== null ? `${formatNumber(portfolio.top5_weight_pct, 1)}%` : "—"}
            />
            <StatCard
              label="Top 10 weight"
              value={portfolio.top10_weight_pct !== null ? `${formatNumber(portfolio.top10_weight_pct, 1)}%` : "—"}
            />
            <StatCard
              label="HHI concentration"
              value={portfolio.hhi !== null ? formatNumber(portfolio.hhi, 0) : "—"}
              hint={portfolio.hhi_label ? HHI_LABELS[portfolio.hhi_label] ?? portfolio.hhi_label : undefined}
              valueClassName={
                portfolio.hhi_label === "high_concentration"
                  ? "text-rose-400"
                  : portfolio.hhi_label === "moderate_concentration"
                    ? "text-amber-400"
                    : "text-emerald-400"
              }
            />
            {portfolio.average_ytm_pct !== null && (
              <StatCard
                label="Avg YTM"
                value={`${formatNumber(portfolio.average_ytm_pct, 2)}%`}
                hint={
                  portfolio.credit_quality_coverage_pct !== null
                    ? `Over ${formatNumber(portfolio.credit_quality_coverage_pct, 1)}% rated holdings`
                    : undefined
                }
              />
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-800 bg-[var(--surface-1)] shadow-sm p-4">
              <h3 className="text-sm text-slate-400 mb-3">By sector</h3>
              <AllocationBar slices={portfolio.sector_allocation} />
            </div>
            <div className="rounded-lg border border-slate-800 bg-[var(--surface-1)] shadow-sm p-4">
              <h3 className="text-sm text-slate-400 mb-3">By company size</h3>
              <AllocationBar slices={portfolio.market_cap_allocation} />
            </div>
            <div className="rounded-lg border border-slate-800 bg-[var(--surface-1)] shadow-sm p-4">
              <h3 className="text-sm text-slate-400 mb-3">By type of investment</h3>
              <AllocationBar slices={portfolio.instrument_type_allocation} />
            </div>
            {portfolio.credit_quality_allocation.length > 0 && (
              <div className="rounded-lg border border-slate-800 bg-[var(--surface-1)] shadow-sm p-4">
                <h3 className="text-sm text-slate-400 mb-3">By credit quality</h3>
                <AllocationBar slices={portfolio.credit_quality_allocation} />
                {portfolio.credit_quality_coverage_pct !== null && (
                  <p className="text-sm text-slate-500 mt-2">
                    Covers {formatNumber(portfolio.credit_quality_coverage_pct, 1)}% of the portfolio (rated debt/
                    money-market holdings only — equity holdings have no credit rating).
                  </p>
                )}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-sm text-slate-400 mb-3">Biggest holdings</h3>
            <HoldingsTable holdings={portfolio.top_holdings} />
          </div>
          <p className="text-sm text-slate-500">
            Weights shown are of disclosed holdings only ({formatNumber(portfolio.total_disclosed_weight_pct, 1)}%
            of the portfolio) — remaining exposure (cash, undisclosed holdings) is not shown.
          </p>
        </div>
      ) : (
        <p className="text-sm text-slate-500">No portfolio holdings data available for this fund yet.</p>
      )}
    </section>
  );
}
