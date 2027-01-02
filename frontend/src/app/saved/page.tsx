import { SavedPortfoliosSection } from "@/components/mix/SavedPortfolios";
import { SavedFunds } from "@/components/saved/SavedFunds";
import { SiteHeader } from "@/components/layout/SiteHeader";

export const metadata = {
  title: "Saved funds and portfolios — ThinkFin",
  description: "The funds and portfolios you saved on this device.",
  // Everyone's list is their own, so there is nothing here to search for.
  robots: { index: false, follow: true },
};

export default function SavedPage() {
  return (
    <div className="min-h-screen bg-[var(--canvas)] text-white">
      <SiteHeader />
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-10">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Saved</h1>
          <p className="mt-1 text-slate-400">
            Kept in this browser only. We do not see your list, and clearing your browser data removes it.
          </p>
        </div>
        <SavedPortfoliosSection title="Portfolios" />
        <section>
          <h2 className="mb-3 text-lg font-bold">Funds</h2>
          <SavedFunds />
        </section>
      </main>
    </div>
  );
}
