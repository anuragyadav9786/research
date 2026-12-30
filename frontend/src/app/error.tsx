"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

import { Busy } from "@/components/layout/Busy";

/** Next.js's error boundary for this route segment and everything under it.
 * Without this, an unhandled fetch failure (backend down, a 500) fell
 * through to Next's default unstyled error screen — every other failure
 * mode on this site (empty results, a missing fund) already gets a
 * branded, explained state; this was the one gap where it didn't. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const [retrying, startRetry] = useTransition();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-4">
      <div className="text-center space-y-3 max-w-sm">
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <p className="text-slate-400 text-sm">
          This page couldn&apos;t load its data — the backend may be temporarily unavailable. This is not a
          reflection of the funds or numbers themselves.
        </p>
        <div className="flex items-center justify-center gap-4 pt-1">
          <button
            type="button"
            disabled={retrying}
            aria-busy={retrying}
            onClick={() =>
              startRetry(() => {
                // reset() alone redraws the same failed answer.
                router.refresh();
                reset();
              })
            }
            className="text-sm rounded-md border border-indigo-500 bg-indigo-500 px-4 py-2 font-medium text-[#ffffff] hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
          >
            {retrying ? <Busy>Trying again…</Busy> : "Try again"}
          </button>
          <Link
            href="/"
            className="text-sm text-indigo-500 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 rounded-sm"
          >
            ← Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
