import test from "node:test";
import { tallyVotes } from "../app/components/poker/tally.ts";
import assert from "node:assert/strict";
import { nearestEstimate } from "../app/components/poker/estimate.ts";

test("nearest numeric card by value, preserving deck order on ties", () => {
  assert.equal(nearestEstimate(4.33, ["?", "8", "3", "5"]), 5);
  assert.equal(nearestEstimate(4, ["3", "5"]), 3);
  assert.equal(nearestEstimate(0.4, ["0", "0.5"]), 0.5);
  assert.equal(nearestEstimate(0, ["0", "1"]), 0);
});

test("no suggestion without numeric votes and usable cards", () => {
  assert.equal(nearestEstimate(null, ["0", "1"]), null);
  assert.equal(nearestEstimate(1, ["S", "M", "?", "-1", "Infinity", ""]), null);
});

test("votes are tallied by popularity, then deck order", () => {
  assert.deepEqual(tallyVotes({ a: "8", b: "3", c: "5", d: "5" }, ["3", "5", "8"]), [
    { value: "5", count: 2 }, { value: "3", count: 1 }, { value: "8", count: 1 },
  ]);
  assert.deepEqual(tallyVotes({}, ["1"]), []);
});
