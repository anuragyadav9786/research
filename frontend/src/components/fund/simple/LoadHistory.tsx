"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const CARD = "rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-6 text-slate-400";

/** Stands in for the figures of a fund nobody has opened before: asks for its
 * past prices, then redraws the page with them. */
export function LoadHistory({ fundId }: { fundId: number }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let left = false;
    fetch(`/load-history/${fundId}`, { method: "POST" })
      .then((response) => response.json())
      .then(({ ready }) => {
        if (left) return;
        if (ready) router.refresh();
        else setFailed(true);
      })
      .catch(() => {
        if (!left) setFailed(true);
      });
    return () => {
      left = true;
    };
  }, [fundId, router]);

  if (failed) {
    return (
      <div className={CARD}>
        <p>We could not collect this fund&rsquo;s past prices just now.</p>
        {/* Draws the page with whatever prices are already saved. */}
        <a href={`/research/${fundId}?prices=saved`} rel="nofollow" className="mt-2 inline-block underline underline-offset-4">
          Try again
        </a>
      </div>
    );
  }
  return (
    <p className={CARD} role="status">
      Collecting this fund&rsquo;s past prices. This can take a few seconds the first time.
    </p>
  );
}
