import assert from "node:assert/strict";
import { test } from "node:test";

import { feeParts, isHighTrading } from "./fees.ts";

test("the parts shown always add up to the total shown", () => {
  assert.deepEqual(feeParts(15.08, 0.68), { own: 0.68, trading: 14.4 });
  assert.deepEqual(feeParts(15.08, 0.68, 10_000), { own: 68, trading: 1440 });
  // 4.2439 shows as 4.24 and 0.1785 as 0.18.
  assert.deepEqual(feeParts(4.2439, 0.1785), { own: 0.18, trading: 4.06 });
});

test("a fund with no trading cost has none", () => {
  assert.deepEqual(feeParts(0.5, 0.5), { own: 0.5, trading: 0 });
});

test("only an unusual trading cost is explained", () => {
  assert.equal(isHighTrading(0.17), false);
  assert.equal(isHighTrading(14.4), true);
});
