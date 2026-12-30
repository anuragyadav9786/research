export function StatCard({
  label,
  value,
  valueClassName = "",
  hint,
  ariaLabel,
}: {
  label: string;
  value: string;
  valueClassName?: string;
  hint?: string;
  /** Overrides the default label/value/hint screen-reader announcement —
   * for a card whose meaning isn't fully carried by its visible text
   * alone (e.g. distinguishing why a value is unavailable). */
  ariaLabel?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-800 bg-[var(--surface-1)] shadow-sm p-4" aria-label={ariaLabel} role={ariaLabel ? "group" : undefined}>
      <div className="text-sm text-slate-400" aria-hidden={ariaLabel ? true : undefined}>
        {label}
      </div>
      <div className={`text-xl font-semibold mt-1 ${valueClassName}`} aria-hidden={ariaLabel ? true : undefined}>
        {value}
      </div>
      {hint && (
        <div className="text-sm text-slate-500 mt-1" aria-hidden={ariaLabel ? true : undefined}>
          {hint}
        </div>
      )}
    </div>
  );
}
