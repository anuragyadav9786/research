/** A button's label while its work is running: a turning ring and the words.
 * Set `aria-busy` on the button too, which keeps it in full colour. */
export function Busy({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center justify-center gap-2">
      <span
        aria-hidden="true"
        className="size-4 flex-none animate-spin rounded-full border-2 border-current border-t-transparent"
      />
      {children}
    </span>
  );
}
