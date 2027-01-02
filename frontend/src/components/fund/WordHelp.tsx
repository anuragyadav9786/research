"use client";

import { useId, useState } from "react";

/** A word with a "?" beside it. Pressing it explains the word in place, which
 * works on a phone, where there is no hovering. */
export function WordHelp({ word, children }: { word: string; children: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      {word}
      <button
        type="button"
        aria-label={`What does “${word}” mean?`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="-my-2 inline-flex h-9 w-9 items-center justify-center rounded-full align-middle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold ${open ? "bg-indigo-500 text-[#ffffff]" : "bg-indigo-900 text-indigo-300"}`}>
          ?
        </span>
      </button>
      <span id={id} hidden={!open} className="mb-1 mt-1 block text-sm font-normal text-slate-300">
        {children}
      </span>
    </>
  );
}
