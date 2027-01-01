"use client";

import { useEffect, useState } from "react";
import { Share2 } from "lucide-react";

import { IconButton } from "@/components/fund/IconButton";
import { makeFundImage, type FundImageFacts } from "@/lib/fundImage";

const NOTE_MS = 4000;
const NOTES = {
  ready: null,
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
  const [state, setState] = useState<keyof typeof NOTES>("ready");

  useEffect(() => {
    if (state !== "saved" && state !== "failed") return;
    const timer = setTimeout(() => setState("ready"), NOTE_MS);
    return () => clearTimeout(timer);
  }, [state]);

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

  const making = state === "making";
  return (
    <IconButton icon={Share2} label="Share fund as an image" note={NOTES[state]} onClick={share} disabled={making} aria-busy={making} />
  );
}
