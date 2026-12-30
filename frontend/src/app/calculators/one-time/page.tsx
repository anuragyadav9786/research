import { OneTimeCalculator } from "@/components/calculators/Calculator";
import { CalculatorPage } from "@/components/calculators/CalculatorPage";
import { formatSpokenRupees } from "@/lib/format";
import { growOnce } from "@/lib/savings";

export const metadata = {
  title: "One-time investment (lumpsum) calculator — ThinkFin",
  description:
    "See what one investment could become after 5, 10 or 20 years at a growth rate you choose, with a slower case beside it.",
};

const YEARS = [5, 10, 15, 20];

export default function OneTimePage() {
  return (
    <CalculatorPage
      path="/calculators/one-time"
      title="What could one investment become?"
      intro="Investing an amount once is often called a lumpsum."
      calculator={<OneTimeCalculator />}
      tableTitle="What ₹1 lakh could become"
      tableHead={["Growth a year", ...YEARS.map((y) => `${y} years`)]}
      tableRows={[4, 6, 8, 10, 12].map((growth) => [
        `${growth}%`,
        ...YEARS.map((years) => formatSpokenRupees(growOnce(100000, growth, years))),
      ])}
      tableNote="The rates are examples to compare, not returns you can expect."
      how="Each year, the whole amount grows by the rate you chose, including the growth from earlier years. We assume the same rate every year. Real investments rise in some years and fall in others."
    />
  );
}
