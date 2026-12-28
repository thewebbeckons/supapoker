import type { WorkItemActivityKind, WorkItemStatus } from "../../../../../shared/utils/planning.ts";

/**
 * D1 allows at most 100 bound parameters per SQL statement.
 * - Each `work_items` bulk UPDATE binds ~5 fixed params + N item IDs -> chunk IDs at 80.
 * - Each `work_item_activity` insert row binds 7 params -> chunk rows at 12 (84 params).
 * - Cap individual `db.batch` calls at 80 statements so very large sprints stay
 *   under D1 batch payload limits while still committing sprint + item changes together.
 */
export const SPRINT_ITEM_UPDATE_CHUNK_SIZE = 80;
export const SPRINT_ACTIVITY_INSERT_CHUNK_SIZE = 12;
export const SPRINT_BATCH_STATEMENT_LIMIT = 80;

export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidCalendarDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
  );
}

export function validateSprintDates(startsOn: string | null, endsOn: string | null): string | null {
  if (startsOn && !isValidCalendarDate(startsOn)) return "Start date must be a valid YYYY-MM-DD date.";
  if (endsOn && !isValidCalendarDate(endsOn)) return "End date must be a valid YYYY-MM-DD date.";
  if (startsOn && endsOn && endsOn < startsOn) return "End date must be on or after the start date.";
  return null;
}

export function isUniqueConstraintError(error: unknown, depth = 0): boolean {
  if (!error || depth > 4) return false;
  if (typeof error === "string") {
    return /UNIQUE constraint failed|SQLITE_CONSTRAINT_UNIQUE/i.test(error);
  }
  if (typeof error === "object") {
    const record = error as { message?: unknown; cause?: unknown; code?: unknown };
    if (typeof record.code === "string" && /SQLITE_CONSTRAINT_UNIQUE/i.test(record.code)) return true;
    if (typeof record.message === "string" && /UNIQUE constraint failed|SQLITE_CONSTRAINT_UNIQUE/i.test(record.message)) {
      return true;
    }
    if (record.cause) return isUniqueConstraintError(record.cause, depth + 1);
  }
  return false;
}

export function chunkList<T>(items: readonly T[], size: number): T[][] {
  if (size < 1) throw new Error("Chunk size must be positive.");
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size));
  }
  return result;
}

export interface SprintCompletionItem {
  id: string;
  status: WorkItemStatus;
  sprintId: string | null;
}

export interface PlannedActivityRow {
  workItemId: string;
  kind: WorkItemActivityKind;
  fromValue: string | null;
  toValue: string | null;
}

export interface SprintCompletionPlan {
  doneItemIds: string[];
  unfinishedItemIds: string[];
  /** Item IDs moved to backlog (status -> backlog, sprintId -> null). */
  toBacklogItemIds: string[];
  /** Item IDs moved to another planned sprint, keeping their board status. */
  toPlannedSprintKeepStatusIds: string[];
  /** Item IDs moved to another planned sprint whose status was not a board status and must become `todo`. */
  toPlannedSprintResetToTodoIds: string[];
  activityRows: PlannedActivityRow[];
}

const BOARD_STATUS_SET = new Set<WorkItemStatus>(["todo", "in_progress", "in_review", "done"]);

/**
 * Computes which items stay on the completed sprint, which move, and what
 * activity entries must be written. Finished (`done`) items stay untouched.
 */
export function planSprintCompletion(
  items: readonly SprintCompletionItem[],
  sourceSprintId: string,
  targetSprintId: string | null,
): SprintCompletionPlan {
  const doneItemIds: string[] = [];
  const unfinishedItemIds: string[] = [];
  const toBacklogItemIds: string[] = [];
  const toPlannedSprintKeepStatusIds: string[] = [];
  const toPlannedSprintResetToTodoIds: string[] = [];
  const activityRows: PlannedActivityRow[] = [];

  for (const item of items) {
    if (item.status === "done") {
      doneItemIds.push(item.id);
      continue;
    }

    unfinishedItemIds.push(item.id);

    if (targetSprintId === null) {
      toBacklogItemIds.push(item.id);
      if (item.status !== "backlog") {
        activityRows.push({
          workItemId: item.id,
          kind: "status",
          fromValue: item.status,
          toValue: "backlog",
        });
      }
      activityRows.push({
        workItemId: item.id,
        kind: "sprint",
        fromValue: sourceSprintId,
        toValue: null,
      });
    } else {
      if (BOARD_STATUS_SET.has(item.status)) {
        toPlannedSprintKeepStatusIds.push(item.id);
      } else {
        toPlannedSprintResetToTodoIds.push(item.id);
        activityRows.push({
          workItemId: item.id,
          kind: "status",
          fromValue: item.status,
          toValue: "todo",
        });
      }
      activityRows.push({
        workItemId: item.id,
        kind: "sprint",
        fromValue: sourceSprintId,
        toValue: targetSprintId,
      });
    }
  }

  return {
    doneItemIds,
    unfinishedItemIds,
    toBacklogItemIds,
    toPlannedSprintKeepStatusIds,
    toPlannedSprintResetToTodoIds,
    activityRows,
  };
}

/**
 * Plans activity records when deleting a planned sprint that already has items
 * assigned to it (those items return to the backlog so board invariants hold).
 */
export function planPlannedSprintDeletion(
  items: readonly SprintCompletionItem[],
  sprintId: string,
): { itemIds: string[]; activityRows: PlannedActivityRow[] } {
  const itemIds: string[] = [];
  const activityRows: PlannedActivityRow[] = [];

  for (const item of items) {
    itemIds.push(item.id);
    if (item.status !== "backlog") {
      activityRows.push({
        workItemId: item.id,
        kind: "status",
        fromValue: item.status,
        toValue: "backlog",
      });
    }
    activityRows.push({
      workItemId: item.id,
      kind: "sprint",
      fromValue: sprintId,
      toValue: null,
    });
  }

  return { itemIds, activityRows };
}
