import { changeColour, dayName, formatChange, monthlyFigures, monthName, yearOf, type FundGraphData } from "@/lib/fundGraph";

function Closed({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details>
      <summary className="min-h-11 cursor-pointer rounded-sm py-3 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
        {title}
      </summary>
      <div className="space-y-2.5 pb-4 text-slate-400">{children}</div>
    </details>
  );
}

/** What the page keeps closed until someone asks for it. */
export function ClosedSections({ data, benchmark }: { data: FundGraphData; benchmark: string | null }) {
  const { months } = data;
  const years = [...new Set(months.map(({ key }) => yearOf(key)))].reverse();
  const lastDay = data.gaps.reduce((day, gap) => day + gap, data.firstDay);

  return (
    <section className="divide-y divide-slate-800 rounded-3xl border border-slate-800 bg-[var(--surface-1)] px-[18px] py-2 sm:px-6">
      <Closed title="See the months year by year">
        <table className="w-full text-right text-sm tabular-nums text-slate-100 [&_td]:border-t [&_td]:border-slate-800 [&_td]:px-1 [&_td]:py-1.5 [&_th]:px-1 [&_th]:py-1.5">
          <thead className="align-bottom">
            <tr>
              <th scope="col" className="text-left">Year</th>
              <th scope="col">Months up</th>
              <th scope="col">Months down</th>
              <th scope="col">Worst month</th>
              <th scope="col">Best month</th>
            </tr>
          </thead>
          <tbody>
            {years.map((year) => {
              const { positive, negative, worst, best } = monthlyFigures(months.filter(({ key }) => yearOf(key) === year));
              return (
                <tr key={year}>
                  <td className="text-left">{year}</td>
                  <td>{positive}</td>
                  <td>{negative}</td>
                  <td className={changeColour(worst.fund)}>{formatChange(worst.fund)}</td>
                  <td className={changeColour(best.fund)}>{formatChange(best.fund)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Closed>
      <Closed title="How we work this out">
        <p>
          <b>Each bar</b> is the change from the last price of the month before to the last price of that month. The first
          one is {monthName(months[0].key)}, because our first price is from {dayName(data.firstDay)}. A month is added once
          it has ended.
        </p>
        <p>
          <b>An average up month</b> adds up only the months that went up and divides by how many there were. An average down
          month does the same with the months that went down. Both are shown on ₹10,000.
        </p>
        <p>
          <b>Live through it</b> picks 12 real months in a row, at random. Guessing &ldquo;down&rdquo; keeps your money out
          for that month, and it earns nothing. Tax and exit charges are not counted.
        </p>
        {data.cut && (
          <p>
            <b>Older prices</b> are left out.{" "}
            {data.cut === "jump"
              ? "Just before our first price, the price moved by more than 17% in one day. That is usually a mistake in the old records, not a real gain or loss."
              : "There is a month without any price just before our first one."}
          </p>
        )}
        {benchmark && (
          <p>
            <b>Above benchmark</b> is the fund&rsquo;s change that month minus the change in its benchmark, {benchmark}. If
            the fund rose 3% and the benchmark rose 2%, the bar shows +1%. &ldquo;Fell less than the benchmark&rdquo; looks
            only at months when the benchmark fell. It also counts months when the fund rose instead.
          </p>
        )}
        <p>
          <b>SIP performance</b> buys the fund every month on the day you pick, at that day&rsquo;s price. If the market was
          closed, it uses the next day that had a price. XIRR is the yearly rate that turns your monthly amounts into the
          final value.
        </p>
        <p>
          Prices are for the Direct plan, from {dayName(data.firstDay)} to {dayName(lastDay)}. The fund&rsquo;s yearly cost is
          already taken out. Tax is not.
        </p>
      </Closed>
    </section>
  );
}
