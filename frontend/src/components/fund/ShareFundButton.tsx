"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";

import { makeFundImage, type FundImageFacts } from "@/lib/fundImage";

const LABELS = {
  ready: "Share as image",
  making: "Making the image…",
  saved: "Image saved",
  failed: "Could not make the image",
} as const;

function save(file: File) {
  const address = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = address;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), 10_000);
}

/** On a phone this opens the phone's own share list (WhatsApp and the rest)
 * with a picture of the fund. On a computer it saves the picture. */
export function ShareFundButton({ facts }: { facts: FundImageFacts }) {
  const [state, setState] = useState<keyof typeof LABELS>("ready");

  async function share() {
    setState("making");
    try {
      const file = await makeFundImage(facts);
      const onPhone = window.matchMedia("(pointer: coarse)").matches;
      if (onPhone && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          setState("ready");
          return;
        } catch (err) {
          // Closing the share list is not a failure.
          if (err instanceof DOMException && err.name === "AbortError") {
            setState("ready");
            return;
          }
        }
      }
      save(file);
      setState("saved");
    } catch {
      setState("failed");
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      disabled={state === "making"}
      className="inline-flex min-h-10 flex-none items-center gap-2 rounded-full border border-slate-700 px-4 text-sm font-semibold hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
    >
      <Share2 aria-hidden="true" className="h-4 w-4 text-indigo-500" />
      <span aria-live="polite">{LABELS[state]}</span>
    </button>
  );
}
