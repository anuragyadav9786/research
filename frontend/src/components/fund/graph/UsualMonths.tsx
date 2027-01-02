import { formatChange, formatMoney, type FundMonth } from "@/lib/fundGraph";
import { monthStory, STORY_AMOUNT } from "@/lib/monthStory";

const DOTS = Array.from({ length: 10 }, (_, i) => i);

function Rupees({ title, change }: { title: string; change: number }) {
  const up = change > 0;
  return (
    <p className="rounded-2xl bg-[var(--canvas)] p-3 sm:px-4">
      <span className="block text-sm text-slate-400">{title}</span>
      <b className={`text-xl tabular-nums ${up ? "text-emerald-400" : "text-rose-400"}`}>
        {up ? "+" : "−"}
        {formatMoney(Math.abs(change) * STORY_AMOUNT)}
      </b>
    </p>
  );
}

/** The months in the graph as something to picture: ten dots, and what an
 * average up or down month did to ₹10,000. */
export function UsualMonths({ months }: { months: FundMonth[] }) {
  const { total, up, down, upOfTen, averageUp, averageDown, yearly } = monthStory(months.map((month) => month.fund));
  if (upOfTen === null) return null;
  const exact = upOfTen === 10 || upOfTen === 0;
  return (
    <div className="mt-3">
      <p className="text-lg">
        {exact ? (upOfTen ? "Every month went up." : "No month went up.") : <>About <b>{upOfTen} in every 10 months</b> went up.</>}
      </p>
      <div aria-hidden="true" className="mt-2.5 flex max-w-sm gap-1.5">
        {DOTS.map((i) => (
          <span
            key={i}
            className={`flex aspect-square flex-1 items-center justify-center rounded-full text-sm font-bold text-[#ffffff] ${i < upOfTen ? "bg-[var(--gain)]" : "bg-[var(--fall)]"}`}
          >
            {i < upOfTen ? "↑" : "↓"}
          </span>
        ))}
      </div>
      <p className="mt-4 font-semibold">With {formatMoney(STORY_AMOUNT)} in this fund</p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:gap-3">
        {averageUp !== null && <Rupees title="An average up month" change={averageUp} />}
        {averageDown !== null && <Rupees title="An average down month" change={averageDown} />}
      </div>
      {yearly !== null && (
        <p className="mt-3 text-slate-400">
          Most places show only one number: <b className="text-slate-100">{formatChange(yearly)} a year</b>. Behind it were{" "}
          {up} up and {down} down {total === 1 ? "month" : "months"}.
        </p>
      )}
    </div>
  );
}
