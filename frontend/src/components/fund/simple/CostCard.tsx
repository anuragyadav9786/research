import { SimpleCard } from "./SimpleCard";
import { formatDate, formatRupees } from "@/lib/format";
import type { FundFees } from "@/types/fund";

const EXAMPLE_AMOUNT = 10000;

export function CostCard({ fees }: { fees: FundFees | null }) {
  if (!fees) {
    return (
      <SimpleCard title="What does it cost?" subtitle="We cannot show this yet">
        <p className="mt-4 text-sm text-slate-400">We do not have this fund&apos;s yearly fee.</p>
      </SimpleCard>
    );
  }
  const direct = (EXAMPLE_AMOUNT * fees.direct.total) / 100;
  const regular = fees.regular && (EXAMPLE_AMOUNT * fees.regular.total) / 100;
  // Rounded first, so the difference agrees with the two amounts on show.
  const extra = regular === null ? 0 : Math.round(regular) - Math.round(direct);

  return (
    <SimpleCard title="What does it cost?" subtitle={`The yearly fee on ${formatDate(fees.as_of_date)}`}>
      <div className="mt-4 space-y-3">
        <p>
          <b className="text-4xl">{formatRupees(direct)}</b> a year for every {formatRupees(EXAMPLE_AMOUNT)} you have in it (
          {fees.direct.total.toFixed(2)}%)
        </p>
        {extra > 0 && (
          <p>
            This is the Direct plan, which you buy yourself. The Regular plan, sold through a distributor, costs{" "}
            <b>{formatRupees(regular)}</b>. That is {formatRupees(extra)} more every year.
          </p>
        )}
        <p className="text-sm text-slate-400">
          You never get a bill. The fund takes the fee out a little each day, so the returns on this page already have it
          taken off.
        </p>
      </div>
    </SimpleCard>
  );
}
