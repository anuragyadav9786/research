import Link from "next/link";

import { COMPANY, HELP_URL } from "@/lib/company";

const FOOTER_LINKS = [
  { href: "/research", label: "Research" },
  { href: "/research/compare", label: "Compare" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/calculators", label: "Calculators" },
  { href: "/market", label: "Market Pulse" },
  { href: "/saved", label: "Saved funds" },
  { href: "/learn", label: "Learn" },
  { href: "/methodology", label: "Data & Methodology" },
  { href: "/why-thinkfin", label: "Why ThinkFin?" },
  { href: "/privacy", label: "Privacy" },
  { href: "/disclaimer", label: "Disclaimer" },
] as const;

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950";

/** Shared footer, rendered once from the root layout, so every page says who
 * runs the site and offers help from a person. */
export function SiteFooter() {
  return (
    <footer className="border-t border-slate-800 bg-slate-950 px-4 py-8 text-sm text-slate-400 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-5">
          <p>
            <b className="block text-base text-slate-100">Not sure which fund to choose?</b>
            Talk to us. We are a mutual fund distributor.
          </p>
          <a
            href={HELP_URL}
            target="_blank"
            rel="noopener"
            className={`rounded-full bg-indigo-500 px-6 py-3 font-semibold text-[#ffffff] hover:bg-indigo-700 ${FOCUS_RING}`}
          >
            Get help choosing
          </a>
        </div>

        <div className="flex flex-col justify-between gap-5 sm:flex-row">
          <p className="flex-none text-base text-slate-200">
            <b className="block">{COMPANY.name}</b>
            {COMPANY.tagline}
            <span className="block">{COMPANY.arn}</span>
            <a href={`mailto:${COMPANY.email}`} className={`text-sm text-indigo-500 underline ${FOCUS_RING}`}>
              {COMPANY.email}
            </a>
          </p>
          <nav aria-label="All pages" className="flex max-w-lg flex-wrap content-start gap-x-5 gap-y-2">
            {FOOTER_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className={`rounded-sm hover:text-slate-300 ${FOCUS_RING}`}>
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <p className="border-t border-slate-800 pt-4">
          Mutual fund investments are subject to market risks. Read all scheme related documents carefully. ThinkFin
          shows information, not investment advice. If you invest through us, we may earn a commission from the fund
          house.
        </p>
      </div>
    </footer>
  );
}
