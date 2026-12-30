import Link from "next/link";

import { GUIDES } from "@/lib/guides";

export function GuideLinks({ title, except }: { title: string; except?: string }) {
  return (
    <nav aria-label={title} className="space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      {GUIDES.filter((guide) => guide.slug !== except).map((guide) => (
        <Link
          key={guide.slug}
          href={`/learn/${guide.slug}`}
          className="block rounded-2xl border border-slate-800 bg-[var(--surface-1)] p-5 shadow-sm transition-colors hover:border-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <span className="block font-semibold">{guide.title}</span>
          <span className="block text-sm text-slate-400">{guide.summary}</span>
        </Link>
      ))}
    </nav>
  );
}
