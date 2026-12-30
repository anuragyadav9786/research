export const CALCULATORS = [
  {
    path: "/calculators/goal",
    title: "Goal calculator",
    question: "How much should I save each month to reach an amount?",
    example: "For example, ₹10 lakh in 10 years",
  },
  {
    path: "/calculators/monthly-saving",
    title: "Monthly saving (SIP) calculator",
    question: "What could my monthly saving become?",
    example: "For example, ₹5,000 a month for 10 years",
  },
  {
    path: "/calculators/one-time",
    title: "One-time investment calculator",
    question: "What could one investment become?",
    example: "For example, ₹1 lakh left for 10 years",
  },
] as const;

export type CalculatorPath = (typeof CALCULATORS)[number]["path"];
