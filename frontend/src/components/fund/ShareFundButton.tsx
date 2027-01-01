"use client";

import { useEffect, useState } from "react";
import { Share2 } from "lucide-react";

import { IconButton } from "@/components/fund/IconButton";
import { makeFundImage, type FundImageFacts } from "@/lib/fundImage";
import { getSharedView, shareWords, viewQuery } from "@/lib/fundShare";

const NOTE_MS = 4000;
const NOTES = {
  ready: null,
  making: "Making the image…",
  savedWithLink: "Image saved, link copied",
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

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** On a phone this opens the phone's own share list (WhatsApp and the rest)
 * with a picture of the fund and a link to the graph as it is set now. On a
 * computer it saves the picture and copies the link. */
export function ShareFundButton({ facts }: { facts: FundImageFacts }) {
  const [state, setState] = useState<keyof typeof NOTES>("ready");

  useEffect(() => {
    if (state === "ready" || state === "making") return;
    const timer = setTimeout(() => setState("ready"), NOTE_MS);
    return () => clearTimeout(timer);
  }, [state]);

  async function share() {
    setState("making");
    try {
      const shared = getSharedView();
      const words = shareWords(facts.name, shared);
      const link = `${window.location.origin}/research/${facts.id}${shared ? `?${viewQuery(shared.view)}` : ""}`;
      const text = `${words.message}\n${link}`;
      const file = await makeFundImage(facts, words);
      const onPhone = window.matchMedia("(pointer: coarse)").matches;
      if (onPhone && navigator.canShare?.({ files: [file], text })) {
        try {
          await navigator.share({ files: [file], text });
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
      setState((await copy(text)) ? "savedWithLink" : "saved");
    } catch {
      setState("failed");
    }
  }

  const making = state === "making";
  return (
    <IconButton icon={Share2} label="Share this fund" note={NOTES[state]} onClick={share} disabled={making} aria-busy={making} />
  );
}
