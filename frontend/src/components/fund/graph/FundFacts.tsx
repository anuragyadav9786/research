import { WordHelp } from "@/components/fund/WordHelp";
import { EXAMPLE_AMOUNT } from "@/lib/constants";
import { feeParts, isHighTrading } from "@/lib/fees";
import { formatDate, formatRupees } from "@/lib/format";
import { dayName, type FundGraphData } from "@/lib/fundGraph";
import { WORDS } from "@/lib/words";
import type { FundDetail } from "@/types/fund";

const DAY_MS = 86_400_000;
/** A fund with prices for less time than this is called new. */
const NEW_FUND_DAYS = 365;

function Fact({ label, value, note, help }: { label: string; value: string; note?: React.ReactNode; help?: string }) {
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
  firstPrice,
}: {
  fund: FundDetail;
  benchmark: string | null;
  /** Null while the fund's prices are not loaded. */
  data: FundGraphData | null;
  hasBenchmark: boolean;
  /** The day of the oldest price we hold, also for a fund too new for the
   * graph. Null while its prices are not loaded. */
  firstPrice: string | null;
}) {
  const since = data && data.prices.length > 0 ? dayName(data.firstDay).replace(/^\d+ /, "") : null;
  const benchmarkNote = !data
    ? undefined
    : !hasBenchmark
      ? "We do not have its monthly figures"
      : /\bTRI\b/.test(benchmark ?? "")
        ? "Dividends counted"
        : undefined;
  const cost = fund.fees ? { total: fund.fees.direct.total, ...feeParts(fund.fees.direct.total, fund.fees.direct.base) } : null;
  const isNew = firstPrice !== null && Date.parse(fund.fees?.as_of_date ?? "") - Date.parse(firstPrice) < NEW_FUND_DAYS * DAY_MS;
  return (
    <dl
      aria-label="Fund facts"
      className={`grid gap-x-3 rounded-3xl border border-slate-800 bg-[var(--surface-1)] px-[18px] py-3 max-sm:divide-y max-sm:divide-slate-800 sm:p-6 ${
        since ? "sm:grid-cols-3" : "sm:grid-cols-2"
      }`}
    >
      <Fact
        label="Yearly cost"
        help={WORDS.fee}
        value={cost ? `${cost.total.toFixed(2)}%` : "Not known"}
        note={
          cost && (
            <>
              <span className="block">{formatRupees((EXAMPLE_AMOUNT * cost.total) / 100)} on {formatRupees(EXAMPLE_AMOUNT)}</span>
              <span className="block">Fund&rsquo;s own fee {cost.own.toFixed(2)}%</span>
              <span className="block">Trading and taxes {cost.trading.toFixed(2)}%</span>
              <span className="block">On {formatDate(fund.fees!.as_of_date)}</span>
            </>
          )
        }
      />
      <Fact label="Benchmark" help={WORDS.benchmark} value={benchmark ?? "Not known"} note={benchmarkNote} />
      {cost && isHighTrading(cost.trading) && (
        <div className="rounded-2xl bg-amber-950 p-4 text-slate-200 max-sm:my-2.5 sm:order-last sm:col-span-full sm:mt-4">
          <dt className="font-semibold">Why is the yearly cost so high?</dt>
          <dd>
            The fund house&rsquo;s own fee is {cost.own.toFixed(2)}%. The other {cost.trading.toFixed(2)}% is mostly the cost of buying
            and selling investments, and taxes on that.{" "}
            {firstPrice === null
              ? "It can look very high in a new fund, which is buying its investments for the first time."
              : isNew
                ? "This fund is new, so it is buying its investments for the first time. That is counted as if it went on all year, so this figure can change a lot."
                : "It is a real cost: it comes out of the fund’s price, like the fee."}
          </dd>
        </div>
      )}
      {since && <Fact label="Prices since" value={since} note={data?.cut ? "Older prices left out" : "Direct plan"} />}
    </dl>
  );
}
