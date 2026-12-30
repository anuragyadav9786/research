/** Four columns are the most that stay readable, and each fund adds several
 * calculations on the backend. */
export const MAX_COMPARED = 4;

const KEYS = ["a", "b", "c", "d"] as const;

export type CompareParams = Partial<Record<(typeof KEYS)[number], string | string[]>>;

/** The fund ids in an address, in order, without repeats or invalid values. */
export function comparedIds(params: CompareParams): number[] {
  const ids = KEYS.map((key) => Number(params[key])).filter((id) => Number.isInteger(id) && id > 0);
  return [...new Set(ids)];
}

export function comparePath(ids: number[]): string {
  return `/research/compare?${ids.map((id, i) => `${KEYS[i]}=${id}`).join("&")}`;
}

/** Every pair once: three items give three pairs, four give six. */
export function pairsOf<T>(items: T[]): [T, T][] {
  return items.flatMap((first, i) => items.slice(i + 1).map((second): [T, T] => [first, second]));
}

/** Runs `load` for two items at a time, in order. The backend has few database
 * connections, and each fund needs several requests, so three or four funds at
 * once could leave other visitors waiting. */
export async function loadInTwos<T, R>(items: T[], load: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += 2) {
    results.push(...(await Promise.all(items.slice(i, i + 2).map(load))));
  }
  return results;
}
