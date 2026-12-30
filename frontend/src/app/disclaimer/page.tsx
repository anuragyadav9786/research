import Link from "next/link";

import { PlainPage, type PlainSection } from "@/components/layout/PlainPage";
import { COMPANY } from "@/lib/company";

export const metadata = {
  title: "Disclaimer — ThinkFin",
  description: "Who runs ThinkFin, how we earn, and what the figures here can and cannot tell you.",
};

const SECTIONS: PlainSection[] = [
  {
    title: "Who we are",
    body: (
      <p>
        ThinkFin is run by {COMPANY.name}, {COMPANY.arn}, an {COMPANY.tagline}. We are not registered with SEBI as an
        investment adviser or a research analyst.
      </p>
    ),
  },
  {
    title: "Information, not advice",
    body: (
      <p>
        This site shows facts about mutual funds. Nothing here is a recommendation to buy, hold or sell a fund. The
        site does not know your goals or how much risk suits you.
      </p>
    ),
  },
  {
    title: "Risk",
    body: (
      <p>
        Mutual fund investments are subject to market risks. Read all scheme related documents carefully. Past
        performance may or may not be sustained in future, and you can get back less than you put in.
      </p>
    ),
  },
  {
    title: "How we earn",
    body: (
      <p>
        This site is free. If you invest through us, we may earn a commission from the fund house.
      </p>
    ),
  },
  {
    title: "Direct and Regular plans",
    body: (
      <p>
        Fund figures on this site are for the Direct plan unless we say otherwise. If you invest through us, you invest
        in the Regular plan, which has its own price, fee and returns.
      </p>
    ),
  },
  {
    title: "The figures",
    body: (
      <p>
        We take care with the figures, but some can be late, missing or wrong. Check the fund house&rsquo;s own documents
        before you decide. See{" "}
        <Link href="/methodology" className="text-indigo-500 underline">
          where our figures come from
        </Link>
        .
      </p>
    ),
  },
];

export default function DisclaimerPage() {
  return <PlainPage title="Disclaimer" updated="30 December 2026" sections={SECTIONS} />;
}
