import type { ReactNode } from "react";

import { SiteHeader } from "./SiteHeader";

export interface PlainSection {
  title: string;
  body: ReactNode;
}

/** A page of short titled paragraphs, such as Privacy. */
export function PlainPage({ title, updated, sections }: { title: string; updated: string; sections: PlainSection[] }) {
  return (
    <div className="min-h-screen bg-[var(--canvas)] text-white">
      <SiteHeader />
      <main className="mx-auto max-w-2xl space-y-5 px-4 py-10">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">Last updated {updated}</p>
        </div>
        {sections.map((section) => (
          <section key={section.title} className="rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-6">
            <h2 className="text-lg font-semibold">{section.title}</h2>
            <div className="mt-1 space-y-2 text-slate-300">{section.body}</div>
          </section>
        ))}
      </main>
    </div>
  );
}
