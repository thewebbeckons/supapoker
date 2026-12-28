import test from "node:test";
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
