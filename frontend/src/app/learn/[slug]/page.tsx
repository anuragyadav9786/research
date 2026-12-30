import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { GuideLinks } from "@/components/learn/GuideLinks";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { GUIDES } from "@/lib/guides";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map(({ slug }) => ({ slug }));
}

async function findGuide({ params }: Props) {
  const { slug } = await params;
  return GUIDES.find((guide) => guide.slug === slug) ?? notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const guide = await findGuide(props);
  return { title: `${guide.title} — ThinkFin`, description: guide.summary };
}

export default async function GuidePage(props: Props) {
  const guide = await findGuide(props);
  return (
    <div className="min-h-screen bg-[var(--canvas)] text-white">
      <SiteHeader />
      <main className="mx-auto max-w-2xl space-y-8 px-4 py-10">
        <article className="space-y-6">
          <div>
            <Link href="/learn" className="text-sm text-slate-500 hover:text-slate-300">
              ← Start from the basics
            </Link>
            <h1 className="mt-3 text-3xl font-bold tracking-tight">{guide.title}</h1>
            <p className="mt-2 text-lg text-slate-400">{guide.summary}</p>
          </div>
          {guide.sections.map((section) => (
            <section key={section.title} className="space-y-2">
              <h2 className="text-xl font-semibold">{section.title}</h2>
              {section.text.map((paragraph) => (
                <p key={paragraph} className="leading-relaxed text-slate-300">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
          <Link href={guide.next.href} className="inline-block rounded-full bg-indigo-500 px-6 py-3 font-semibold text-[#ffffff] hover:bg-indigo-700">
            {guide.next.label}
          </Link>
        </article>
        <GuideLinks title="More guides" except={guide.slug} />
        <p className="text-xs text-slate-500">General information, not investment advice.</p>
      </main>
    </div>
  );
}
