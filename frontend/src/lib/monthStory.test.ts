import assert from "node:assert/strict";
import { test } from "node:test";

import { afterLastMonth, canGuess, changesFromPrices, monthsFromPrices, monthStory, playRound, roundStart } from "./monthStory.ts";

const near = (actual: number | null, expected: number) => assert.ok(actual !== null && Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test("counts and averages up and down months apart", () => {
  const story = monthStory([0.02, 0.04, -0.03, 0]);
  assert.deepEqual([story.total, story.up, story.down], [4, 2, 1]);
  near(story.averageUp, 0.03);
  near(story.averageDown, -0.03);
  assert.equal(story.upOfTen, null, "too few months to speak of ten");
  assert.equal(story.yearly, null, "too few months for a yearly figure");
});

test("a fund with no down month has no average down month", () => {
  assert.equal(monthStory([0.01]).averageDown, null);
});

test("out of ten only says all or none when that is true", () => {
  const months = (up: number, down: number) => [...Array(up).fill(0.01), ...Array(down).fill(-0.01)];
  assert.equal(monthStory(months(36, 0)).upOfTen, 10);
  assert.equal(monthStory(months(35, 1)).upOfTen, 9);
  assert.equal(monthStory(months(1, 35)).upOfTen, 1);
  assert.equal(monthStory(months(0, 12)).upOfTen, 0);
  assert.equal(monthStory(months(22, 14)).upOfTen, 6);
});

test("the yearly figure compounds", () => {
  near(monthStory(Array(24).fill(0.01)).yearly, 1.01 ** 12 - 1);
});

test("a guess of down keeps the money out for that month", () => {
  const round = playRound([0.1, -0.5, 0.2, 0.9], ["up", "down", "up"], 100);
  [100, 110, 110, 132].forEach((worth, i) => near(round.yours[i], worth));
  assert.equal(round.yours.length, 4, "only months lived so far");
  near(round.stayed[3], 100 * 1.1 * 0.5 * 1.2);
});

test("the score counts right guesses, and saying up every time", () => {
  const round = playRound([0.1, -0.5, 0.2, 0], ["down", "down", "up", "up"]);
  assert.deepEqual(round.right, [false, true, true, false]);
  assert.equal(round.score, 2);
  assert.equal(round.alwaysUp, 2);
});

test("a round always fits inside the months there are", () => {
  assert.equal(roundStart(12, 0.999), 0);
  assert.equal(roundStart(30, 0), 0);
  assert.equal(roundStart(30, 0.9999), 18);
  assert.equal(roundStart(30, 0.9999, 6), 24, "a shorter round can start later");
});

test("no guessing for a fund that is new or hardly ever falls", () => {
  const months = (up: number, down: number) => [...Array(up).fill(0.01), ...Array(down).fill(-0.01)];
  assert.equal(canGuess(months(6, 5)), "too new");
  assert.equal(canGuess(months(99, 1)), "rarely falls");
  assert.equal(canGuess(months(20, 10)), "yes");
});

test("what followed an up month is kept apart from what followed a down month", () => {
  const changes = Array.from({ length: 41 }, (_, i) => (i % 2 ? -0.01 : 0.01));
  assert.deepEqual(afterLastMonth(changes), { up: 0, down: 10 });
  assert.equal(afterLastMonth(changes.slice(0, 15)), null);
});

test("an index month runs to the next month's first price", () => {
  const months = monthsFromPrices("2013-12", [100, 110, 99]);
  assert.deepEqual(months.map(({ key }) => key), [2013 * 12 + 11, 2014 * 12]);
  near(months[1].fund, -0.1);
});

test("changes come from neighbouring prices, newest kept", () => {
  const changes = changesFromPrices([100, 110, 99], 1);
  assert.equal(changes.length, 1);
  near(changes[0], -0.1);
});
