import { UsualMonths } from "./UsualMonths";
import { WordHelp } from "@/components/fund/WordHelp";
import {
  benchmarkFigures,
  changeColour,
  dayName,
  formatChange,
  formatMoney,
  monthlyFigures,
  monthName,
  type FundMonth,
  type Sip,
} from "@/lib/fundGraph";
import { WORDS } from "@/lib/words";

export interface Figure {
  label: string;
  value: string;
  note?: string;
  colour?: string;
  /** What the label means, for a word not everyone knows. */
  help?: string;
}

export const changeFigure = (label: string, change: number, note?: string, help?: string): Figure => ({
  label,
  help,
  value: formatChange(change),
  note,
  colour: changeColour(change),
});

const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;

export function FigureGrid({ figures }: { figures: Figure[] }) {
  // An odd last figure fills its row on a phone.
  const odd = figures.length % 2 === 1;
  const columns = { 3: "md:grid-cols-3", 5: "md:grid-cols-5" }[figures.length] ?? "md:grid-cols-4";
  return (
    <div className={`mt-3.5 grid grid-cols-2 gap-2 sm:gap-3 ${columns}`}>
      {figures.map(({ label, value, note, colour, help }) => (
        <div key={label} className={`rounded-2xl bg-[var(--canvas)] p-3 sm:px-4 sm:py-3.5 ${odd ? "max-md:last:col-span-2" : ""}`}>
          <p className="text-sm text-slate-400">{help ? <WordHelp word={label}>{help}</WordHelp> : label}</p>
          <p className={`text-[19px] font-bold leading-snug tabular-nums sm:text-[22px] ${colour ?? ""}`}>{value}</p>
          {note && <p className="text-sm text-slate-400">{note}</p>}
        </div>
      ))}
    </div>
  );
}

export function MonthlyFigures({ months }: { months: FundMonth[] }) {
  const { positive, negative, best, worst, average } = monthlyFigures(months);
  // From a year on, UsualMonths already says how many went up and down.
  const counted = months.length >= 12;
  return (
    <>
      <UsualMonths months={months} />
      <FigureGrid
        figures={[
          ...(counted
            ? []
            : [
                { label: "Months it went up", value: String(positive), colour: "text-emerald-400" },
                { label: "Months it went down", value: String(negative), colour: "text-rose-400" },
              ]),
          changeFigure("Best month", best.fund, monthName(best.key)),
          changeFigure("Worst month", worst.fund, monthName(worst.key)),
          changeFigure("Average month", average, undefined, WORDS.average),
        ]}
      />
    </>
  );
}

export function BenchmarkFigures({ months }: { months: FundMonth[] }) {
  const { beat, fundTotal, benchmarkTotal, fell, fellLess } = benchmarkFigures(months);
  const n = months.length;
  const over = `Over ${n % 12 === 0 ? count(n / 12, "year") : count(n, "month")}`;
  return (
    <FigureGrid
      figures={[
        { label: "Months it beat the benchmark", value: `${beat} of ${n}` },
        changeFigure("Fund’s total return", fundTotal, over),
        changeFigure("Benchmark’s total return", benchmarkTotal, over, WORDS.benchmark),
        {
          label: "Fell less than the benchmark",
          value: fell ? `${fellLess} of ${fell}` : "None",
          note: fell ? "months when it fell" : "The benchmark did not fall",
        },
      ]}
    />
  );
}

export function SipFigures({ sip }: { sip: Sip }) {
  const end = sip.points[sip.points.length - 1];
  return (
    <FigureGrid
      figures={[
        { label: "You put in", value: formatMoney(end.paid), note: count(sip.purchases.length, "purchase") },
        { label: "Worth at the end", value: formatMoney(end.worth), note: dayName(end.day) },
        changeFigure("Absolute return", end.worth / end.paid - 1, "In total", WORDS.absolute),
        sip.yearly === null
          ? { label: "XIRR", value: "Not shown", note: "Under a year", help: WORDS.xirr }
          : changeFigure("XIRR", sip.yearly, "A year", WORDS.xirr),
      ]}
    />
  );
}
