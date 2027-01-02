import assert from "node:assert/strict";
import test from "node:test";
import {
  applyOptimisticMove,
  BOARD_SORT_STEP,
  computeColumnSummary,
  computeDaysLeft,
  computeMoveSortOrder,
  computeSprintProgress,
  createBoardMoveCoordinator,
  formatPoints,
  groupBoardColumns,
  resolveFullColumnTargetIndex,
  validateSprintDateRange,
} from "../app/components/board/-logic.ts";
import {
  chunkList,
  isUniqueConstraintError,
  planPlannedSprintDeletion,
  planSprintCompletion,
  SPRINT_ACTIVITY_INSERT_CHUNK_SIZE,
  SPRINT_ITEM_UPDATE_CHUNK_SIZE,
  validateSprintDates,
} from "../server/api/workspaces/[workspace]/sprints/-helpers.ts";

test("computeMoveSortOrder calculates empty, top, bottom, and midpoint positions", () => {
  assert.equal(computeMoveSortOrder([], 0), BOARD_SORT_STEP);

  const items = [
    { id: "a", number: 1, sortOrder: 1024 },
    { id: "b", number: 2, sortOrder: 2048 },
    { id: "c", number: 3, sortOrder: 3072 },
  ];

  // Insert at top
  assert.equal(computeMoveSortOrder(items, 0), 0);
  // Insert between a and b
  assert.equal(computeMoveSortOrder(items, 1), 1536);
  // Insert between b and c
  assert.equal(computeMoveSortOrder(items, 2), 2560);
  // Insert at bottom
  assert.equal(computeMoveSortOrder(items, 3), 4096);
  // Moving an item already in the column excludes itself first
  assert.equal(computeMoveSortOrder(items, 1, "a"), 2560);
  assert.equal(computeMoveSortOrder(items, 0, "c"), 0);
});

test("resolveFullColumnTargetIndex maps filtered drops without colliding with hidden items", () => {
  const full = [
    { id: "a", number: 1, sortOrder: 1024 },
    { id: "hidden", number: 2, sortOrder: 2048 },
    { id: "b", number: 3, sortOrder: 3072 },
  ];
  const visible = [full[0]!, full[2]!];

  // Dropping between `a` and `b` in filtered view maps to index 2 (between `hidden` and `b`)
  const fullIndex = resolveFullColumnTargetIndex(full, visible, 1, "x");
  assert.equal(fullIndex, 2);
  assert.equal(computeMoveSortOrder(full, fullIndex, "x"), 2560);
});

test("groupBoardColumns orders by sortOrder then number and ignores non-board statuses", () => {
  const grouped = groupBoardColumns([
    { id: "1", number: 5, status: "todo", sortOrder: 2048 },
    { id: "2", number: 2, status: "todo", sortOrder: 1024 },
    { id: "3", number: 1, status: "todo", sortOrder: 1024 },
    { id: "4", number: 4, status: "backlog", sortOrder: 1024 },
    { id: "5", number: 3, status: "done", sortOrder: 512 },
  ]);

  assert.deepEqual(grouped.todo.map(i => i.id), ["3", "2", "1"]);
  assert.deepEqual(grouped.done.map(i => i.id), ["5"]);
  assert.deepEqual(grouped.in_progress, []);
  assert.deepEqual(grouped.in_review, []);
});

test("computeColumnSummary and computeSprintProgress use points and fall back to item count", () => {
  assert.deepEqual(
    computeColumnSummary([{ estimate: 0.5 }, { estimate: 1.5 }, { estimate: null }]),
    { count: 3, points: 2, estimatedCount: 2 },
  );

  // Points mode
  const withPoints = computeSprintProgress([
    { status: "todo", estimate: 3 },
    { status: "in_progress", estimate: 5 },
    { status: "done", estimate: 2 },
    { status: "done", estimate: null },
  ]);
  assert.equal(withPoints.mode, "points");
  assert.equal(withPoints.totalPoints, 10);
  assert.equal(withPoints.donePoints, 2);
  assert.equal(withPoints.percent, 20);
  assert.equal(withPoints.doneItems, 2);
  assert.equal(withPoints.unfinishedItems, 2);

  // Fallback to item count when nothing is estimated
  const unestimated = computeSprintProgress([
    { status: "todo", estimate: null },
    { status: "in_review", estimate: null },
    { status: "done", estimate: null },
    { status: "done", estimate: null },
  ]);
  assert.equal(unestimated.mode, "items");
  assert.equal(unestimated.percent, 50);
  assert.equal(formatPoints(2.5), "2.5");
  assert.equal(formatPoints(3.0), "3");
});

test("computeDaysLeft and sprint date range validation handle boundaries", () => {
  const today = new Date(2026, 4, 10); // May 10, 2026
  assert.equal(computeDaysLeft("2026-05-15", today)?.label, "5 days left");
  assert.equal(computeDaysLeft("2026-05-11", today)?.label, "1 day left");
  assert.equal(computeDaysLeft("2026-05-10", today)?.label, "Ends today");
  assert.equal(computeDaysLeft("2026-05-09", today)?.label, "1 day overdue");
  assert.equal(computeDaysLeft("2026-05-06", today)?.label, "4 days overdue");
  assert.equal(computeDaysLeft(null, today), null);

  assert.equal(validateSprintDateRange("2026-05-01", "2026-05-14"), null);
  assert.equal(validateSprintDateRange("2026-05-14", "2026-05-14"), null);
  assert.match(validateSprintDateRange("2026-05-15", "2026-05-14") ?? "", /on or after/);
  assert.match(validateSprintDates("2026-02-30", null) ?? "", /valid YYYY-MM-DD/);
});

test("board move coordinator serializes rapid moves of the same card and prevents stale overwrites", async () => {
  type MockItem = { id: string; status: "todo" | "in_progress" | "in_review" | "done"; sortOrder: number };
  let items: MockItem[] = [{ id: "item-1", status: "todo", sortOrder: 1024 }];

  const sent: Array<{ status: string; sortOrder: number }> = [];
  const resolvers: Array<() => void> = [];

  const coordinator = createBoardMoveCoordinator<MockItem>({
    getItem: id => items.find(i => i.id === id),
    applyOptimistic: (id, target) => {
      items = applyOptimisticMove(items, id, target);
    },
    applyConfirmed: (confirmed) => {
      items = items.map(i => (i.id === confirmed.id ? confirmed : i));
    },
    rollback: (id, snapshot) => {
      items = items.map(i => (i.id === id ? snapshot : i));
    },
    persist: (id, target) => {
      sent.push({ status: target.status, sortOrder: target.sortOrder });
      return new Promise<MockItem>((resolve) => {
        resolvers.push(() => resolve({ id, status: target.status, sortOrder: target.sortOrder }));
      });
    },
  });

  // Move 1 starts immediately
  const firstPromise = coordinator.enqueue("item-1", { status: "in_progress", sortOrder: 1024 });
  assert.equal(items[0]!.status, "in_progress");
  assert.equal(sent.length, 1);

  // Move 2 and Move 3 arrive while Move 1 is still in flight
  void coordinator.enqueue("item-1", { status: "in_review", sortOrder: 1024 });
  void coordinator.enqueue("item-1", { status: "done", sortOrder: 2048 });
  assert.equal(items[0]!.status, "done");
  assert.equal(items[0]!.sortOrder, 2048);
  // Still only Move 1 sent so far (no concurrent out-of-order PATCH)
  assert.equal(sent.length, 1);

  // Background refetch during in-flight move preserves latest optimistic target
  const merged = coordinator.mergeServerItems([{ id: "item-1", status: "todo", sortOrder: 1024 }]);
  assert.equal(merged[0]!.status, "done");

  // Resolve Move 1: UI must stay at "done", and Move 3 is dispatched (Move 2 coalesced)
  resolvers.shift()!();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(items[0]!.status, "done");
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[1], { status: "done", sortOrder: 2048 });

  // Resolve Move 3
  resolvers.shift()!();
  await firstPromise;
  assert.equal(coordinator.hasPending("item-1"), false);
  assert.deepEqual(items[0], { id: "item-1", status: "done", sortOrder: 2048 });
});

test("board move coordinator rolls back to last confirmed state when save fails", async () => {
  type MockItem = { id: string; status: "todo" | "in_progress" | "in_review" | "done"; sortOrder: number };
  let items: MockItem[] = [{ id: "item-1", status: "todo", sortOrder: 1024 }];
  let errors = 0;

  const coordinator = createBoardMoveCoordinator<MockItem>({
    getItem: id => items.find(i => i.id === id),
    applyOptimistic: (id, target) => {
      items = applyOptimisticMove(items, id, target);
    },
    applyConfirmed: (confirmed) => {
      items = items.map(i => (i.id === confirmed.id ? confirmed : i));
    },
    rollback: (id, snapshot) => {
      items = items.map(i => (i.id === id ? snapshot : i));
    },
    persist: async () => {
      throw new Error("Network failure");
    },
    onError: () => {
      errors += 1;
    },
  });

  await coordinator.enqueue("item-1", { status: "done", sortOrder: 512 });
  assert.equal(errors, 1);
  assert.deepEqual(items[0], { id: "item-1", status: "todo", sortOrder: 1024 });
});

test("planSprintCompletion keeps done items and plans moves + activity for backlog or planned sprint", () => {
  const items = [
    { id: "done-1", status: "done" as const, sprintId: "s1" },
    { id: "todo-1", status: "todo" as const, sprintId: "s1" },
    { id: "prog-1", status: "in_progress" as const, sprintId: "s1" },
  ];

  const toBacklog = planSprintCompletion(items, "s1", null);
  assert.deepEqual(toBacklog.doneItemIds, ["done-1"]);
  assert.deepEqual(toBacklog.toBacklogItemIds, ["todo-1", "prog-1"]);
  assert.equal(toBacklog.activityRows.length, 4); // 2 items x (status + sprint)

  const toPlanned = planSprintCompletion(items, "s1", "s2");
  assert.deepEqual(toPlanned.doneItemIds, ["done-1"]);
  assert.deepEqual(toPlanned.toPlannedSprintKeepStatusIds, ["todo-1", "prog-1"]);
  assert.deepEqual(toPlanned.toPlannedSprintResetToTodoIds, []);
  assert.equal(toPlanned.activityRows.length, 2); // 2 items x sprint only
  assert.deepEqual(toPlanned.activityRows[0], {
    workItemId: "todo-1",
    kind: "sprint",
    fromValue: "s1",
    toValue: "s2",
  });
});

test("planPlannedSprintDeletion and D1 chunking stay within parameter limits", () => {
  const manyItems = Array.from({ length: 175 }, (_, i) => ({
    id: `item-${i}`,
    status: "todo" as const,
    sprintId: "planned-1",
  }));

  const plan = planPlannedSprintDeletion(manyItems, "planned-1");
  assert.equal(plan.itemIds.length, 175);
  assert.equal(plan.activityRows.length, 350);

  const itemChunks = chunkList(plan.itemIds, SPRINT_ITEM_UPDATE_CHUNK_SIZE);
  assert.equal(itemChunks.length, 3);
  assert.ok(itemChunks.every(c => c.length <= 80));

  const activityChunks = chunkList(plan.activityRows, SPRINT_ACTIVITY_INSERT_CHUNK_SIZE);
  assert.equal(activityChunks.length, 30);
  // 12 rows x 7 bound params = 84 <= 100 D1 bound parameter limit
  assert.ok(activityChunks.every(c => c.length * 7 <= 100));
});

test("isUniqueConstraintError detects nested SQLite/D1 constraint errors", () => {
  assert.equal(isUniqueConstraintError(new Error("D1_ERROR: UNIQUE constraint failed: sprints.workspace_id")), true);
  assert.equal(isUniqueConstraintError({ cause: { message: "SQLITE_CONSTRAINT_UNIQUE" } }), true);
  assert.equal(isUniqueConstraintError(new Error("Something else")), false);
});
