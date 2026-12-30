import { GoalCalculator } from "@/components/calculators/Calculator";
import { CalculatorPage } from "@/components/calculators/CalculatorPage";
import { formatRupees, formatSpokenRupees } from "@/lib/format";
import { monthlyForGoal, START_GROWTH } from "@/lib/savings";

export const metadata = {
  title: "Goal calculator: how much to save each month — ThinkFin",
  description:
    "How much should you save each month for ₹10 lakh, ₹50 lakh or ₹1 crore? Choose the amount, the years and the growth rate, and see the monthly SIP you would need.",
};

const YEARS = [5, 10, 15, 20];

export default function GoalPage() {
  return (
    <CalculatorPage
      path="/calculators/goal"
      title="How much should I save each month for my goal?"
      intro="Enter the amount you need and when you need it."
      calculator={<GoalCalculator />}
      tableTitle="Monthly saving for common goals"
      tableHead={["Goal", ...YEARS.map((y) => `${y} years`)]}
      tableRows={[500000, 1000000, 2500000, 5000000, 10000000].map((goal) => [
        formatSpokenRupees(goal),
        ...YEARS.map((years) => formatRupees(monthlyForGoal(goal, 0, START_GROWTH, years))),
      ])}
      tableNote={`Assumes ${START_GROWTH}% growth every year, which is not promised. If growth is lower, you need to save more.`}
      how="We assume you invest on the first day of each month and that the money grows at the same rate all the way. First we grow what you have already saved. Then we find the monthly amount that fills the rest, rounded up to a whole rupee. Many calculators divide the yearly rate by 12, which adds a little extra growth, so their monthly amount can be slightly lower than ours."
    />
  );
}
