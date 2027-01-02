import assert from "node:assert/strict";
import { test } from "node:test";

import {
  equalShares,
  fitShares,
  growth,
  mixMonths,
  mixPath,
  pieces,
  putIn,
  readSettings,
  run,
  stepShare,
  sumOf,
  withNewFund,
  type Part,
  type Plan,
} from "./fundMix.ts";

const close = (got: number, wanted: number) => assert.ok(Math.abs(got - wanted) < 1e-6, `${got} is not ${wanted}`);

// Two funds over 12 months: one doubles, the other halves.
const MIX: Part[] = [
  { share: 75, series: { first: 0, prices: Array.from({ length: 13 }, (_, k) => 100 * 2 ** (k / 12)) } },
  { share: 25, series: { first: 0, prices: Array.from({ length: 13 }, (_, k) => 40 * 0.5 ** (k / 12)) } },
];
const ONCE: Plan = { way: "once", amount: 1000 };
const MONTHLY: Plan = { way: "monthly", amount: 1000 };

test("shares always come out as whole numbers that make 100", () => {
  assert.deepEqual(equalShares(3), [34, 33, 33]);
  assert.deepEqual(fitShares([40, 30, 25]), [42, 32, 26]);
  assert.deepEqual(fitShares([0, 0]), [50, 50]);
  for (const shares of [[1, 1, 1], [60, 45], [5, 0, 90, 3], [100, 100, 100, 100, 100]]) assert.equal(sumOf(fitShares(shares)), 100);
});

test("a new fund gets an equal part and the others keep their proportions", () => {
  assert.deepEqual(withNewFund([]), [100]);
  assert.deepEqual(withNewFund([100]), [50, 50]);
  assert.deepEqual(withNewFund([80, 20]), [54, 13, 33]);
  assert.equal(sumOf(withNewFund([0, 0])), 100);
});

test("the buttons go to the next multiple of five", () => {
  assert.equal(stepShare(33, true), 35);
  assert.equal(stepShare(33, false), 30);
  assert.equal(stepShare(35, true), 40);
  assert.equal(stepShare(0, false), 0);
  assert.equal(stepShare(100, true), 100);
});

test("one-time money grows with each fund's own price", () => {
  const line = growth(MIX, ONCE, 0, 12);
  assert.equal(line.length, 13);
  close(line[0], 1000);
  close(line[12], 750 * 2 + 250 / 2);
});

test("the graph ends at the headline figure, and the funds add up to it", () => {
  for (const plan of [ONCE, MONTHLY, { way: "rising", amount: 1000 } as Plan]) {
    const { value } = run(MIX, plan, 0, 12);
    close(growth(MIX, plan, 0, 12)[12], value);
    const each = pieces(MIX, plan, 0, 12);
    close(sumOf(each.map((piece) => piece.value)), value);
    close(sumOf(each.map((piece) => piece.putIn)), putIn(plan, 12));
    close(sumOf(each.map((piece) => piece.nowPct)), 100);
  }
});

test("monthly money starts at nothing", () => {
  const line = growth(MIX, MONTHLY, 0, 12);
  assert.equal(line[0], 0);
  close(line[1], 750 * 2 ** (1 / 12) + 250 * 0.5 ** (1 / 12));
});

test("shares that do not make 100 give the same result as the same proportions that do", () => {
  const half = MIX.map((part) => ({ ...part, share: part.share / 2 }));
  close(run(half, ONCE, 0, 12).value, run(MIX, ONCE, 0, 12).value);
});

test("a link brings the same portfolio back", () => {
  const settings = { funds: [{ id: 12, share: 40 }, { id: 7, share: 55 }], way: "monthly" as const, amount: 5000, years: 3 };
  const query = Object.fromEntries(new URL(mixPath(settings), "https://x.in").searchParams);
  assert.deepEqual(readSettings(query), settings);
  assert.equal(mixPath({ ...settings, funds: [] }), "/portfolio/build");
});

test("a link that makes no sense gives an empty or equal portfolio", () => {
  assert.deepEqual(readSettings({ funds: "x-1,-4-50,3-900" }).funds, []);
  assert.deepEqual(readSettings({ funds: "3-0,4-0" }).funds, [{ id: 3, share: 50 }, { id: 4, share: 50 }]);
  assert.equal(readSettings({ funds: "3-50,3-50" }).funds.length, 1);
});

test("a month is each fund's change, counted by its share", () => {
  const mix = [
    { share: 75, ends: { first: 0, prices: [100, 110, 99] } },
    { share: 25, ends: { first: 0, prices: [50, 40, 44] } },
  ];
  const months = mixMonths(mix, { first: 1, prices: [200, 210] }, 60);
  assert.deepEqual(months.map(({ month }) => month), [1, 2]);
  close(months[0].change, 0.75 * 0.1 - 0.25 * 0.2);
  close(months[1].change, -0.75 * 0.1 + 0.25 * 0.1);
  close(months[1].funds[1].added, 0.025);
  // The index has no price before month 1, so no change for it either.
  assert.equal(months[0].market, null);
  close(months[1].market!, 0.05);
});

test("months start where every fund has them, and a bar stays the same in a shorter graph", () => {
  const old = { share: 1, ends: { first: 0, prices: [1, 2, 3, 4, 5, 6] } };
  const young = { share: 1, ends: { first: 2, prices: [10, 11, 12] } };
  const all = mixMonths([old, young], null, 60);
  assert.deepEqual(all.map(({ month }) => month), [3, 4]);
  assert.deepEqual(mixMonths([old, young], null, 1), all.slice(-1));
});
