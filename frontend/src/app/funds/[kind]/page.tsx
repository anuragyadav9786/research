import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { FundTable } from "@/components/fund/FundTable";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { listFunds } from "@/lib/api";
import { EXAMPLE_AMOUNT } from "@/lib/constants";
import { formatRupees } from "@/lib/format";
import { FUND_KINDS, spread } from "@/lib/fundKinds";

type Props = { params: Promise<{ kind: string }> };

/** More than any kind has. */
const ALL = 2000;
/** Only index funds have more than this. The rest are a click away. */
const MOST_SHOWN = 100;

async function findKind({ params }: Props) {
  const { kind: slug } = await params;
  return FUND_KINDS.find((kind) => kind.slug === slug) ?? notFound();
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
const percent = (figure: number) => `${figure.toFixed(1)}%`;
const cost = (pct: number) => formatRupees((EXAMPLE_AMOUNT * pct) / 100);

export async function generateMetadata(props: Props): Promise<Metadata> {
  const kind = await findKind(props);
  return {
    title: `${capital(kind.name)}: list, past growth and yearly cost — ThinkFin`,
    description: `${kind.summary} See each fund’s past growth and yearly cost in one list, in plain words. Free.`,
  };
}

function Box({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-4">
      <dt className="text-sm text-slate-400">{label}</dt>
      <dd>
        <b className="block text-2xl tabular-nums">{value}</b>
        <span className="text-sm text-slate-400">{note}</span>
      </dd>
    </div>
  );
}

export default async function FundKindPage(props: Props) {
  const kind = await findKind(props);
  // A failure is left to the error page: an empty list would tell search
  // engines that there are no such funds.
  const { items: funds } = await listFunds({ group: kind.group, sub_category: kind.sub, limit: ALL });
  // A whole group mixes very different funds, so its middle means nothing.
  const growth = kind.sub ? spread(funds.map((fund) => fund.growth_3y_pct)) : null;
  const costs = kind.sub ? spread(funds.map((fund) => fund.fee_pct)) : null;
  const listLink = `/research?${new URLSearchParams(kind.sub ? { group: kind.group, sub: kind.sub } : { group: kind.group })}`;

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-white">
      <SiteHeader active="research" />
      <main className="mx-auto max-w-3xl space-y-8 px-4 py-8">
        <div>
          <Link href="/research" className="text-sm text-slate-500 hover:text-slate-300">
            ← All funds
          </Link>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">{capital(kind.name)}</h1>
          <p className="mt-2 text-lg text-slate-400">{kind.summary}</p>
        </div>

        {(growth || costs) && (
          <section aria-label="These funds in numbers" className="space-y-2">
            <dl className="grid grid-cols-2 gap-3">
              {growth && (
                <Box
                  label="Middle growth a year, last 3 years"
                  value={percent(growth.middle)}
                  note={`Half are between ${percent(growth.low)} and ${percent(growth.high)}`}
                />
              )}
              {costs && (
                <Box
                  label={`Middle yearly cost on ${formatRupees(EXAMPLE_AMOUNT)}`}
                  value={cost(costs.middle)}
                  note={`Half are between ${cost(costs.low)} and ${cost(costs.high)}`}
                />
              )}
            </dl>
            <p className="text-sm text-slate-400">
              “Middle” means half the funds are above it and half are below.
              {growth && growth.count < funds.length && ` Growth counts the ${growth.count} funds with 3 years of prices.`}
            </p>
          </section>
        )}

        <section className="space-y-5 leading-relaxed text-slate-300">
          {[
            ["What do they buy?", kind.buys],
            ["How much can they rise and fall?", kind.moves],
            ["What should I look at when comparing them?", kind.compare],
          ].map(([title, text]) => (
            <div key={title}>
              <h2 className="text-xl font-semibold text-white">{title}</h2>
              <p className="mt-1">{text}</p>
            </div>
          ))}
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="text-xl font-semibold">
              {funds.length > MOST_SHOWN ? `The first ${MOST_SHOWN} of ${funds.length} funds` : `All ${funds.length} funds`}, by name
            </h2>
            <Link href={listLink} className="text-indigo-500 underline underline-offset-4">
              Sort or filter {funds.length > MOST_SHOWN ? "all of them" : "them"}
            </Link>
          </div>
          <p className="text-sm text-slate-400">Direct plan. Past growth does not tell you future growth.</p>
          <FundTable funds={funds.slice(0, MOST_SHOWN)} />
        </section>

        <nav aria-label="Other kinds of fund" className="space-y-3">
          <h2 className="text-xl font-semibold">Other kinds of fund</h2>
          <div className="flex flex-wrap gap-2.5">
            {FUND_KINDS.filter(({ slug }) => slug !== kind.slug).map(({ slug, label }) => (
              <Link
                key={slug}
                href={`/funds/${slug}`}
                className="inline-flex min-h-11 items-center rounded-full border border-slate-800 bg-[var(--surface-1)] px-4 text-sm font-semibold hover:border-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                {label}
              </Link>
            ))}
          </div>
          <Link href="/learn/kinds-of-mutual-fund" className="inline-block text-indigo-500 underline underline-offset-4">
            How the kinds differ
          </Link>
        </nav>
        <p className="text-sm text-slate-400">General information, not investment advice.</p>
      </main>
    </div>
  );
}
