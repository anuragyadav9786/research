import type { LucideIcon } from "lucide-react";

/** A round button with only an icon. Its name shows on hover and is read out
 * by screen readers; `note` is a short message that appears under it. */
export function IconButton({
  icon: Icon,
  label,
  note,
  filled = false,
  ...button
}: {
  icon: LucideIcon;
  label: string;
  note?: string | null;
  filled?: boolean;
} & Pick<React.ComponentProps<"button">, "onClick" | "disabled" | "aria-pressed" | "aria-busy">) {
  return (
    <span className="relative flex-none">
      <button
        type="button"
        aria-label={label}
        title={label}
        className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-700 bg-[var(--surface-1)] hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        {...button}
      >
        <Icon aria-hidden="true" className={`h-5 w-5 text-indigo-500 ${filled ? "fill-current" : ""}`} />
      </button>
      <span role="status">
        {note && (
          <span className="absolute right-0 top-full z-10 mt-1.5 whitespace-nowrap rounded-xl bg-[var(--foreground)] px-3 py-1.5 text-sm text-[#ffffff]">
            {note}
          </span>
        )}
      </span>
    </span>
  );
}
