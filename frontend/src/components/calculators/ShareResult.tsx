"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Link2, MessageCircle } from "lucide-react";

const nothingToWatch = () => () => {};
const BUTTON =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-700 px-5 text-sm font-semibold hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";

/** Sends the answer with a link that opens the calculator on the same numbers. */
export function ShareResult({ message, query }: { message: string; query: string }) {
  const page = useSyncExternalStore(
    nothingToWatch,
    () => window.location.origin + window.location.pathname,
    () => "",
  );
  // The link that was copied, so changing a number brings the button back.
  const [copied, setCopied] = useState("");
  const [failed, setFailed] = useState(false);
  const link = `${page}?${query}`;
  const text = `${message} The growth rate is an assumption, not a promise. See the sum or change the numbers: ${link}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(link);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={BUTTON}
        >
          <MessageCircle aria-hidden="true" className="h-4 w-4" />
          Share on WhatsApp
        </a>
        <button type="button" onClick={copy} className={BUTTON}>
          {copied === link ? <Check aria-hidden="true" className="h-4 w-4" /> : <Link2 aria-hidden="true" className="h-4 w-4" />}
          <span aria-live="polite">{copied === link ? "Link copied" : "Copy link"}</span>
        </button>
      </div>
      {failed && (
        <p role="alert" className="mt-2 break-all text-sm text-slate-400">
          Your browser did not allow copying. Here is the link: {link}
        </p>
      )}
    </div>
  );
}
