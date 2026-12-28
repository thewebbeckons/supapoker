import assert from "node:assert/strict";
import test from "node:test";
import { moveOrder } from "../app/components/work/order.ts";

const rows = ["a", "b", "c", "d"].map((id, index) => ({ id, sortOrder: 1024 * index }));

test("moving to an edge leaves a full step", () => {
  assert.equal(moveOrder(rows, "c", "a"), -1024);
  assert.equal(moveOrder(rows, "b", "d"), 4096);
});
test("moving across hidden rows uses immediate neighbours at the destination", () => {
  assert.equal(moveOrder(rows, "a", "c"), 2560);
  assert.equal(moveOrder(rows, "d", "b"), 512);
});
test("ignore missing and unchanged targets", () => {
  assert.equal(moveOrder(rows, "b", "b"), null);
  assert.equal(moveOrder(rows, "b", "x"), null);
});
