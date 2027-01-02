import assert from "node:assert/strict";
import { test } from "node:test";

import { FUND_KINDS, kindPage, spread } from "./fundKinds.ts";

test("the middle, and the middle half, with unknown figures left out", () => {
  assert.deepEqual(spread([9, null, 1, 5, 3, undefined, 7, 2, 8, 4, 6]), { low: 3, middle: 5, high: 7, count: 9 });
  assert.equal(spread([1, 2, 3, 4, 5, 6, 7, 8])?.middle, 4.5);
});

test("one wrong figure hardly moves them", () => {
  const right = spread([6.5, 6.7, 6.8, 6.8, 6.9, 6.9, 7, 7, 7])!;
  const wrong = spread([-50.4, 6.7, 6.8, 6.8, 6.9, 6.9, 7, 7, 7])!;
  assert.deepEqual(wrong, right);
});

test("no middle from a handful of funds", () => {
  assert.equal(spread([1, 2, 3, 4, 5, 6, 7, null]), null);
  assert.equal(spread([]), null);
});

test("every kind has its own address, and is found by the backend's names", () => {
  assert.equal(new Set(FUND_KINDS.map(({ slug }) => slug)).size, FUND_KINDS.length);
  for (const kind of FUND_KINDS) assert.equal(kindPage(kind.group, kind.sub), `/funds/${kind.slug}`);
  assert.equal(kindPage("Equity"), null);
  assert.equal(kindPage("Equity", "Contra"), null);
});
