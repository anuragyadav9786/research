import { HoldingsAdmin } from "@/components/admin/HoldingsAdmin";
import { SiteHeader } from "@/components/layout/SiteHeader";

export const metadata = {
  title: "Upload fund holdings — ThinkFin",
  robots: { index: false, follow: false },
};

export default function AdminHoldingsPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <SiteHeader />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
        <div>
          <h1 className="text-3xl font-bold">Upload fund holdings</h1>
          <p className="mt-1 text-slate-400">
            Add a fund house&apos;s monthly portfolio file. You see what was read before anything is saved.
          </p>
        </div>
        <HoldingsAdmin />
      </main>
    </div>
  );
}
