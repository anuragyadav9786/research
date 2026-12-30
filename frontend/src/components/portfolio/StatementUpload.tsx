"use client";

import Link from "next/link";
import { useState } from "react";

import { Busy } from "@/components/layout/Busy";
import { ApiError, parseCasStatement } from "@/lib/api";
import type { CASParseResponse } from "@/types/cas";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

/** The first thing on the page: choose the statement, see the result. */
export function StatementUpload({ onResult }: { onResult: (result: CASParseResponse | null) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0] ?? null;
    onResult(null);
    setError(null);
    if (selected && selected.size > MAX_FILE_SIZE_BYTES) {
      setError("This file is bigger than 5 MB.");
      setFile(null);
      return;
    }
    setFile(selected);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setLoading(true);
    setError(null);
    onResult(null);
    try {
      onResult(await parseCasStatement(file, password || undefined));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not read this statement. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-6 shadow-sm"
      >
        <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-slate-700 px-4 py-6 text-center hover:border-indigo-500 focus-within:border-indigo-500">
          <span className="block font-semibold break-all">{file ? file.name : "Choose your statement (PDF)"}</span>
          <span className="block text-sm text-slate-500">{file ? "Tap to choose a different file" : "Up to 5 MB"}</span>
          <input type="file" accept="application/pdf" onChange={handleFileChange} className="sr-only" />
        </label>

        <label className="block text-sm font-semibold">
          Password of the file
          <span className="mt-1 flex items-center gap-3">
            <input
              type={showPassword ? "text" : "password"}
              autoComplete="off"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave empty if it has none"
              className="h-12 w-full rounded-2xl border-2 border-slate-800 bg-[var(--surface-1)] px-4 font-normal focus:border-indigo-500 focus:outline-none"
            />
            <button type="button" onClick={() => setShowPassword((v) => !v)} className="text-sm text-indigo-500">
              {showPassword ? "Hide" : "Show"}
            </button>
          </span>
        </label>

        <button
          type="submit"
          disabled={loading || !file}
          aria-busy={loading}
          className="h-12 w-full rounded-full bg-indigo-500 font-semibold text-[#ffffff] hover:bg-indigo-700 disabled:opacity-40"
        >
          {loading ? <Busy>Reading your statement…</Busy> : "Show my investments"}
        </button>

        <p className="text-sm text-slate-500" aria-live="polite">
          {loading
            ? "This can take a minute or two."
            : "Your file and password are used to show this result and are not saved."}
        </p>
        <p className="text-sm text-slate-500">
          Upload only your own statement, or one you have permission to use.{" "}
          <Link href="/privacy" className="text-indigo-500 underline">
            How we handle it
          </Link>
        </p>
        {error && (
          <p role="alert" className="text-sm text-rose-400">
            {error}
          </p>
        )}
      </form>

      <details className="rounded-2xl border border-slate-800 bg-[var(--surface-1)] px-5 py-4 text-sm">
        <summary className="cursor-pointer font-semibold">How do I get my statement?</summary>
        <p className="mt-3 text-slate-400">
          It is called a Consolidated Account Statement (CAS) and lists your mutual funds from all companies. It is free.
        </p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-400">
          <li>
            Open the{" "}
            <a href="https://www.camsonline.com" target="_blank" rel="noreferrer" className="text-indigo-500 underline">
              CAMS website
            </a>{" "}
            and find “CAS – CAMS + KFintech” under Statements.
          </li>
          <li>Choose a “Detailed” statement, from your first investment until today.</li>
          <li>Enter the email address linked to your investments and choose a password.</li>
          <li>The PDF arrives by email. Upload it here with that password.</li>
        </ol>
      </details>
    </div>
  );
}
