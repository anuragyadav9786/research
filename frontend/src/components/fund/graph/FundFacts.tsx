import { WordHelp } from "@/components/fund/WordHelp";
import { formatDate } from "@/lib/format";
import { dayName, type FundGraphData } from "@/lib/fundGraph";
import { WORDS } from "@/lib/words";
import type { FundDetail } from "@/types/fund";

function Fact({ label, value, note, help }: { label: string; value: string; note?: string; help?: string }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 py-2.5 sm:block sm:py-0">
      <dt className="text-sm text-slate-400">{help ? <WordHelp word={label}>{help}</WordHelp> : label}</dt>
      <dd className="text-right sm:text-left">
        <b className="block text-[17px]">{value}</b>
        {note && <span className="block text-sm text-slate-400">{note}</span>}
      </dd>
    </div>
  );
}

export function FundFacts({
  fund,
  benchmark,
  data,
  hasBenchmark,
}: {
  fund: FundDetail;
  benchmark: string | null;
  /** Null while the fund's prices are not loaded. */
  data: FundGraphData | null;
  hasBenchmark: boolean;
}) {
  const since = data && data.prices.length > 0 ? dayName(data.firstDay).replace(/^\d+ /, "") : null;
  const benchmarkNote = !data
    ? undefined
    : !hasBenchmark
      ? "We do not have its monthly figures"
      : /\bTRI\b/.test(benchmark ?? "")
        ? "Dividends counted"
        : undefined;
  return (
    <dl
      aria-label="Fund facts"
      className={`grid gap-x-3 rounded-3xl border border-slate-800 bg-[var(--surface-1)] px-[18px] py-3 max-sm:divide-y max-sm:divide-slate-800 sm:p-6 ${
        since ? "sm:grid-cols-3" : "sm:grid-cols-2"
      }`}
    >
      <Fact
        label="Yearly fee"
        help={WORDS.fee}
        value={fund.fees ? `${fund.fees.direct.total.toFixed(2)}%` : "Not known"}
        note={fund.fees ? `On ${formatDate(fund.fees.as_of_date)}` : undefined}
      />
      <Fact label="Benchmark" help={WORDS.benchmark} value={benchmark ?? "Not known"} note={benchmarkNote} />
      {since && <Fact label="Prices since" value={since} note={data?.cut ? "Older prices left out" : "Direct plan"} />}
    </dl>
  );
}
