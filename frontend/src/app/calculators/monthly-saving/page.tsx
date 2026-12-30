import { MonthlyCalculator } from "@/components/calculators/Calculator";
import { CalculatorPage } from "@/components/calculators/CalculatorPage";
import { formatRupees, formatSpokenRupees } from "@/lib/format";
import { START_GROWTH, yearByYear } from "@/lib/savings";

export const metadata = {
  title: "SIP calculator: what monthly saving could become — ThinkFin",
  description:
    "See what ₹1,000, ₹5,000 or ₹10,000 a month could become over the years. Choose the growth rate yourself, and raise the amount every year if you like.",
};

const YEARS = [5, 10, 15, 20];

export default function MonthlySavingPage() {
  return (
    <CalculatorPage
      path="/calculators/monthly-saving"
      title="What could my monthly saving become?"
      intro="Investing a fixed amount every month is called an SIP."
      calculator={<MonthlyCalculator />}
      tableTitle="What common monthly amounts could become"
      tableHead={["Each month", ...YEARS.map((y) => `${y} years`)]}
      tableRows={[1000, 2000, 5000, 10000, 25000].map((monthly) => [
        formatRupees(monthly),
        ...YEARS.map((years) =>
          formatSpokenRupees(yearByYear({ monthly, growthPct: START_GROWTH, years })[years - 1].value),
        ),
      ])}
      tableNote={`Assumes ${START_GROWTH}% growth every year, which is not promised. If growth is lower, you end up with less.`}
      how="We assume you invest on the first day of each month and that the money grows at the same rate all the way. If you choose to raise the amount, it goes up once a year. Many calculators divide the yearly rate by 12, which adds a little extra growth, so their answer can be slightly higher than ours."
    />
  );
}
