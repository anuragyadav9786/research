/** Lowest growth a year over the last 3 years, in per cent. */
export const MIN_GROWTHS = [5, 8, 10, 12, 15, 20];

/** Highest yearly fee, in per cent. */
export const MAX_FEES = [0.25, 0.5, 0.75, 1, 1.5];

/** The figure an address asks for, if it is one of those on offer. */
export function pickFigure(options: number[], param: string | undefined): number | undefined {
  return options.find((option) => String(option) === param);
}
