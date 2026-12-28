import assert from "node:assert/strict";
import test from "node:test";
import { effectiveWorkspaceRole, formatDuration, hasWorkspaceRole, parseItemNumbers, slugify } from "../shared/utils/planning.ts";
import { resolvePlacement } from "../shared/utils/work-item-rules.ts";

test("item references are found in branch names and titles", () => {
  assert.deepEqual(parseItemNumbers("OPS", "feat/ops-42-login"), [42]);
  assert.deepEqual(parseItemNumbers("OPS", "OPS-1, OPS-2 and OPS-1 again"), [1, 2]);
  assert.deepEqual(parseItemNumbers("OPS", "DEVOPS-42 OPS-0 OPS-"), []);
});

test("invalid prefixes never reach the pattern", () => {
  assert.deepEqual(parseItemNumbers(".*", "anything-42"), []);
});

test("entering the board uses the running sprint", () => {
  const backlog = { status: "backlog", sprintId: null } as const;
  assert.deepEqual(resolvePlacement(backlog, { status: "in_progress" }, "s1"), {
    ok: true, placement: { status: "in_progress", sprintId: "s1" },
  });
  assert.deepEqual(resolvePlacement(backlog, { status: "todo" }, null), { ok: false, reason: "sprint-required" });
});

test("sprint changes move items on and off the board", () => {
  assert.deepEqual(resolvePlacement({ status: "backlog", sprintId: null }, { sprintId: "s2" }, "s1"), {
    ok: true, placement: { status: "todo", sprintId: "s2" },
  });
  assert.deepEqual(resolvePlacement({ status: "in_review", sprintId: "s1" }, { sprintId: null }, "s1"), {
    ok: true, placement: { status: "backlog", sprintId: null },
  });
  assert.deepEqual(resolvePlacement({ status: "todo", sprintId: "s1" }, { status: "backlog" }, "s1"), {
    ok: true, placement: { status: "backlog", sprintId: null },
  });
});

test("roles rank from requester up to owner", () => {
  assert.equal(hasWorkspaceRole("admin", "member"), true);
  assert.equal(hasWorkspaceRole("requester", "member"), false);
});

test("slugs and durations format cleanly", () => {
  assert.equal(slugify("  Café & Ops!  "), "cafe-ops");
  assert.equal(formatDuration(5400), "1h 30m");
  assert.equal(formatDuration(59), "0m");
  assert.equal(formatDuration(7200), "2h");
});

test("organization admins run every workspace, members only where added", () => {
  assert.equal(effectiveWorkspaceRole("owner", null), "admin");
  assert.equal(effectiveWorkspaceRole("admin", "requester"), "admin");
  assert.equal(effectiveWorkspaceRole("member", "requester"), "requester");
  assert.equal(effectiveWorkspaceRole("member", null), null);
});
