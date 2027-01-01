import { Busy } from "@/components/layout/Busy";
import { formatDate } from "@/lib/format";
import type { HoldingsCheck } from "@/types/adminHoldings";

const RUPEES_PER_CRORE = 10_000_000;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function Section({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <details className="rounded-2xl border border-slate-800 px-5 py-4 text-sm">
      <summary className="cursor-pointer font-semibold">{title}</summary>
      <p className="mt-2 text-slate-500">{note}</p>
      <ul className="mt-3 divide-y divide-slate-800">{children}</ul>
    </details>
  );
}

/** What was read from the files, and the button that saves it. */
export function HoldingsCheckResult({
  check,
  saving,
  onSave,
}: {
  check: HoldingsCheck;
  saving: boolean;
  onSave: () => void;
}) {
  const replacing = check.ready.filter((fund) => fund.replaces_saved).length;

  return (
    <section className="space-y-4 rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-6 shadow-sm">
      <div>
        <h2 className="text-xl font-bold">
          {check.ready.length === 0 ? "Nothing to save" : `${plural(check.ready.length, "fund")} ready to save`}
        </h2>
        <p className="text-sm text-slate-400">
          {check.fund_house}, holdings as of {formatDate(check.as_of_date)}
        </p>
        {check.ready.length === 0 && check.held_back.length > 0 && (
          <p className="mt-2 text-sm text-slate-400">Check that the fund house and month match the files.</p>
        )}
      </div>

      {check.unreadable_files.length > 0 && (
        <div role="alert" className="text-sm text-rose-400">
          <p className="font-semibold">{plural(check.unreadable_files.length, "file")} could not be read:</p>
          <ul className="list-disc pl-5">
            {check.unreadable_files.map((file, i) => (
              <li key={i} className="break-words">
                {file.file_name}: {file.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {check.ready.length > 0 && (
        <Section title={`Ready (${check.ready.length})`} note="The figures add up and the name matches a fund on the site.">
          {check.ready.map((fund) => (
            <li key={fund.scheme_id} className="flex flex-wrap justify-between gap-x-4 py-2">
              <span>
                {fund.name}
                {fund.replaces_saved && <span className="text-slate-500"> (replaces the saved copy)</span>}
              </span>
              <span className="text-slate-500">
                {plural(fund.holdings_count, "holding")}, ₹
                {(fund.total_value_rupees / RUPEES_PER_CRORE).toLocaleString("en-IN", { maximumFractionDigits: 0 })} crore
              </span>
            </li>
          ))}
        </Section>
      )}

      {check.held_back.length > 0 && (
        <Section title={`Held back (${check.held_back.length})`} note="These will not be saved.">
          {check.held_back.map((fund, i) => (
            <li key={i} className="py-2">
              {fund.name}
              <span className="block text-slate-500">{fund.reasons.join("; ")}</span>
            </li>
          ))}
        </Section>
      )}

      {check.missing.length > 0 && (
        <Section title={`Not in these files (${check.missing.length})`} note="Funds on the site that these files do not mention.">
          {check.missing.map((name, i) => (
            <li key={i} className="py-2">
              {name}
            </li>
          ))}
        </Section>
      )}

      {check.ready.length > 0 && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            aria-busy={saving}
            className="h-12 w-full rounded-full bg-indigo-500 font-semibold text-[#ffffff] hover:bg-indigo-700 disabled:opacity-40"
          >
            {saving ? <Busy>Saving…</Busy> : `Save ${plural(check.ready.length, "fund")}`}
          </button>
          <p className="text-sm text-slate-500">
            {replacing > 0 && `${plural(replacing, "fund")} already saved for this month will be replaced. `}
            Visitors will see these holdings on the pages that use holdings.
          </p>
        </div>
      )}
    </section>
  );
}
