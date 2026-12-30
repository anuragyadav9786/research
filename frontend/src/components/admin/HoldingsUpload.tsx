"use client";

import { useState } from "react";

import { HoldingsCheckResult } from "@/components/admin/HoldingsCheckResult";
import { Busy } from "@/components/layout/Busy";
import { ApiError, checkHoldings, saveHoldings } from "@/lib/api";
import type { FundHouse, HoldingsCheck, HoldingsSaved } from "@/types/adminHoldings";

const FIELD =
  "mt-1 h-12 w-full rounded-2xl border-2 border-slate-800 bg-[var(--surface-1)] px-4 font-normal focus:border-indigo-500 focus:outline-none";

/** The last month that has ended, as YYYY-MM. */
function lastMonth(): string {
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
}

export function HoldingsUpload({ password, fundHouses }: { password: string; fundHouses: FundHouse[] }) {
  const [fundHouseId, setFundHouseId] = useState("");
  const [month, setMonth] = useState(lastMonth);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<"check" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<HoldingsCheck | null>(null);
  const [saved, setSaved] = useState<HoldingsSaved | null>(null);

  const input = { fundHouseId: Number(fundHouseId), month, files };

  // A result belongs to the exact choices it was made from.
  function clearResult() {
    setCheck(null);
    setSaved(null);
    setError(null);
  }

  async function run(step: "check" | "save", action: () => Promise<void>) {
    setBusy(step);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : step === "save"
            ? "The connection was lost, so it is not certain that this was saved. Check the files again to see."
            : "Could not reach the server. Please try again.",
      );
      if (step === "save") setCheck(null);
    } finally {
      setBusy(null);
    }
  }

  function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    clearResult();
    run("check", async () => setCheck(await checkHoldings(password, input)));
  }

  function handleSave() {
    if (!check) return;
    run("save", async () => {
      setSaved(await saveHoldings(password, input, check.fingerprint));
      setCheck(null);
    });
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCheck}
        className="rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-6 shadow-sm"
      >
        <fieldset disabled={busy !== null} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold">
              Fund house
              <select
                required
                value={fundHouseId}
                onChange={(e) => {
                  setFundHouseId(e.target.value);
                  clearResult();
                }}
                className={FIELD}
              >
                <option value="">Choose one</option>
                {fundHouses.map((house) => (
                  <option key={house.id} value={house.id}>
                    {house.name} ({house.fund_count})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold">
              Month
              <input
                type="month"
                required
                max={lastMonth()}
                placeholder="YYYY-MM"
                value={month}
                onChange={(e) => {
                  setMonth(e.target.value);
                  clearResult();
                }}
                className={FIELD}
              />
            </label>
          </div>

          <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-slate-700 px-4 py-6 text-center hover:border-indigo-500 focus-within:border-indigo-500">
            <span className="block font-semibold break-all">
              {files.length === 0
                ? "Choose the portfolio files"
                : files.length === 1
                  ? files[0].name
                  : `${files.length} files chosen`}
            </span>
            <span className="block text-sm text-slate-500">
              Excel or ZIP. Choose all of them together if there is one file per fund.
            </span>
            <input
              type="file"
              multiple
              accept=".xlsx,.xls,.zip"
              onChange={(e) => {
                setFiles(Array.from(e.target.files ?? []));
                clearResult();
              }}
              className="sr-only"
            />
          </label>

          <button
            type="submit"
            disabled={files.length === 0}
            aria-busy={busy === "check"}
            className="h-12 w-full rounded-full bg-indigo-500 font-semibold text-[#ffffff] hover:bg-indigo-700 disabled:opacity-40"
          >
            {busy === "check" ? <Busy>Reading the files…</Busy> : "Check these files"}
          </button>
          <p className="text-sm text-slate-500">Checking does not save anything.</p>
        </fieldset>
        {error && (
          <p role="alert" className="mt-3 text-sm text-rose-400">
            {error}
          </p>
        )}
      </form>

      {check && <HoldingsCheckResult check={check} saving={busy === "save"} onSave={handleSave} />}

      {saved && (
        <p role="status" className="rounded-3xl border border-slate-800 bg-[var(--surface-1)] p-6 font-semibold">
          Saved {saved.funds_saved} {saved.funds_saved === 1 ? "fund" : "funds"} from {saved.fund_house} (
          {saved.holdings_saved.toLocaleString("en-IN")} holdings). They show on the site within a minute or two.
        </p>
      )}
    </div>
  );
}
