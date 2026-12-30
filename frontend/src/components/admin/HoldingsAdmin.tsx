"use client";

import { useState } from "react";

import { HoldingsUpload } from "@/components/admin/HoldingsUpload";
import { Busy } from "@/components/layout/Busy";
import { ApiError, listFundHouses } from "@/lib/api";
import type { FundHouse } from "@/types/adminHoldings";

/** Asks for the admin password. It is kept only while the page is open. */
export function HoldingsAdmin() {
  const [password, setPassword] = useState("");
  const [fundHouses, setFundHouses] = useState<FundHouse[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (fundHouses) return <HoldingsUpload password={password} fundHouses={fundHouses} />;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      setFundHouses(await listFundHouses(password));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-6 shadow-sm"
    >
      <label className="block text-sm font-semibold">
        Admin password
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 h-12 w-full rounded-2xl border-2 border-slate-800 bg-[var(--surface-1)] px-4 font-normal focus:border-indigo-500 focus:outline-none"
        />
      </label>
      <button
        type="submit"
        disabled={loading || !password}
        aria-busy={loading}
        className="h-12 w-full rounded-full bg-indigo-500 font-semibold text-[#ffffff] hover:bg-indigo-700 disabled:opacity-40"
      >
        {loading ? <Busy>Checking…</Busy> : "Continue"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}
    </form>
  );
}
