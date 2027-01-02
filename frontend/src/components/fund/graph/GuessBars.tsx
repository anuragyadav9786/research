import type { StoryMonth } from "@/lib/monthStory";

/** The months met so far as bars, and a "?" for each one still to come. */
export function GuessBars({ months, right, count }: { months: StoryMonth[]; right: boolean[]; count: number }) {
  const biggest = Math.max(0.02, ...months.map(({ fund }) => Math.abs(fund)));
  return (
    <div aria-hidden="true" className="mt-4 flex gap-1">
      {Array.from({ length: count }, (_, i) => {
        const change = months[i]?.fund;
        return (
          <span key={i} className="flex-1 text-center text-sm font-bold">
            <span className="relative block h-24">
              <span className="absolute inset-x-0 top-1/2 h-px bg-slate-700" />
              {change === undefined ? (
                <span className="absolute inset-0 flex items-center justify-center rounded-md bg-[var(--canvas)] text-slate-600">?</span>
              ) : (
                <span
                  className={`absolute inset-x-0 rounded-[3px] ${change < 0 ? "top-1/2 bg-[var(--fall)]" : "bottom-1/2 bg-[var(--gain)]"}`}
                  style={{ height: `${Math.max(2, (Math.abs(change) / biggest) * 50)}%` }}
                />
              )}
            </span>
            <span className="block h-6 text-slate-300">{i < right.length && (right[i] ? "✓" : "✗")}</span>
          </span>
        );
      })}
    </div>
  );
}
