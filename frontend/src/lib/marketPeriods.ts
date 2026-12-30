/** Whether a market period is a rise ("bull") rather than a fall. */
export function isRise(regimeType: string): boolean {
  return regimeType === "bull";
}
