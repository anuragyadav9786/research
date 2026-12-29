/** Shown under the site header while a fund's figures are worked out.
 *
 * Used as a Suspense fallback inside the page, not as a `loading.tsx`: that
 * file makes Next.js answer "200 OK" before the fund has been looked up, so
 * search engines would store "not found" and error pages as real ones. */
export function FundLoading() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-6">
      <div className="max-w-sm text-center space-y-4">
        <div
          className="mx-auto h-8 w-8 rounded-full border-2 border-slate-700 border-t-indigo-400 animate-spin"
          role="status"
          aria-label="Loading"
        />
        <p className="text-sm text-slate-300">Getting this fund&rsquo;s figures…</p>
      </div>
    </div>
  );
}
