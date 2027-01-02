import type { WorkItem } from "../../../shared/types/planning.ts";
import { BOARD_STATUSES, type BoardStatus, type WorkItemStatus } from "../../../shared/utils/planning.ts";

/** Matches `SORT_ORDER_STEP` in `server/utils/work-items.ts`. */
export const BOARD_SORT_STEP = 1024;

export interface SortableItem {
  id: string;
  number: number;
  status: WorkItemStatus;
  sortOrder: number;
  estimate?: number | null;
}

export interface ColumnSummary {
  count: number;
  points: number;
  estimatedCount: number;
}

export interface SprintProgress {
  totalItems: number;
  doneItems: number;
  unfinishedItems: number;
  totalPoints: number;
  donePoints: number;
  estimatedItems: number;
  mode: "points" | "items";
  percent: number;
}

export interface DaysLeftInfo {
  days: number;
  label: string;
  isOverdue: boolean;
  isToday: boolean;
}

export interface MoveTarget {
  status: BoardStatus;
  sortOrder: number;
}

export function roundPoints(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatPoints(value: number): string {
  const rounded = roundPoints(value);
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

/** Matches server ordering: ascending `sortOrder`, then ascending `number`. */
export function sortBoardItems<T extends Pick<SortableItem, "sortOrder" | "number">>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.sortOrder - b.sortOrder || a.number - b.number);
}

/** Groups items into the four board columns, sorted within each column. */
export function groupBoardColumns<T extends Pick<SortableItem, "status" | "sortOrder" | "number">>(
  items: readonly T[],
): Record<BoardStatus, T[]> {
  const columns: Record<BoardStatus, T[]> = {
    todo: [],
    in_progress: [],
    in_review: [],
    done: [],
  };

  for (const item of items) {
    if ((BOARD_STATUSES as readonly string[]).includes(item.status)) {
      columns[item.status as BoardStatus].push(item);
    }
  }

  for (const status of BOARD_STATUSES) {
    columns[status] = sortBoardItems(columns[status]);
  }

  return columns;
}

/**
 * Computes a new `sortOrder` when inserting an item at `targetIndex` inside
 * `columnItems` (which should be sorted ascending). Excludes `movedItemId`
 * automatically so within-column moves compute neighbors cleanly.
 */
export function computeMoveSortOrder(
  columnItems: readonly Pick<SortableItem, "id" | "sortOrder" | "number">[],
  targetIndex: number,
  movedItemId?: string,
): number {
  const sorted = sortBoardItems(columnItems).filter(item => item.id !== movedItemId);
  if (sorted.length === 0) return BOARD_SORT_STEP;

  const clamped = Math.max(0, Math.min(targetIndex, sorted.length));
  if (clamped === 0) {
    return sorted[0]!.sortOrder - BOARD_SORT_STEP;
  }
  if (clamped >= sorted.length) {
    return sorted[sorted.length - 1]!.sortOrder + BOARD_SORT_STEP;
  }

  const prev = sorted[clamped - 1]!;
  const next = sorted[clamped]!;
  return (prev.sortOrder + next.sortOrder) / 2;
}

/**
 * Maps a drop position in a filtered column view back to an insertion index
 * in the full column list (excluding `movedItemId`), so drops while filters
 * are active never collide with hidden neighbors.
 */
export function resolveFullColumnTargetIndex(
  fullColumnItems: readonly Pick<SortableItem, "id" | "sortOrder" | "number">[],
  visibleColumnItems: readonly Pick<SortableItem, "id" | "sortOrder" | "number">[],
  visibleTargetIndex: number,
  movedItemId?: string,
): number {
  const fullRemaining = sortBoardItems(fullColumnItems).filter(item => item.id !== movedItemId);
  const visibleRemaining = sortBoardItems(visibleColumnItems).filter(item => item.id !== movedItemId);

  if (visibleRemaining.length === 0) return fullRemaining.length;

  const clamped = Math.max(0, Math.min(visibleTargetIndex, visibleRemaining.length));
  if (clamped >= visibleRemaining.length) {
    const lastVisible = visibleRemaining[visibleRemaining.length - 1]!;
    const idx = fullRemaining.findIndex(item => item.id === lastVisible.id);
    return idx === -1 ? fullRemaining.length : idx + 1;
  }

  const anchor = visibleRemaining[clamped]!;
  const idx = fullRemaining.findIndex(item => item.id === anchor.id);
  return idx === -1 ? fullRemaining.length : idx;
}

export function applyOptimisticMove<T extends Pick<SortableItem, "id" | "status" | "sortOrder">>(
  items: readonly T[],
  itemId: string,
  target: MoveTarget,
): T[] {
  return items.map(item =>
    item.id === itemId
      ? { ...item, status: target.status, sortOrder: target.sortOrder }
      : item,
  );
}

export function computeColumnSummary(items: readonly Pick<SortableItem, "estimate">[]): ColumnSummary {
  let points = 0;
  let estimatedCount = 0;
  for (const item of items) {
    if (typeof item.estimate === "number" && Number.isFinite(item.estimate)) {
      points += item.estimate;
      estimatedCount += 1;
    }
  }
  return {
    count: items.length,
    points: roundPoints(points),
    estimatedCount,
  };
}

export function computeSprintProgress(
  items: readonly Pick<SortableItem, "status" | "estimate">[],
): SprintProgress {
  let doneItems = 0;
  let totalPoints = 0;
  let donePoints = 0;
  let estimatedItems = 0;

  for (const item of items) {
    const isDone = item.status === "done";
    if (isDone) doneItems += 1;
    if (typeof item.estimate === "number" && Number.isFinite(item.estimate)) {
      estimatedItems += 1;
      totalPoints += item.estimate;
      if (isDone) donePoints += item.estimate;
    }
  }

  const roundedTotalPoints = roundPoints(totalPoints);
  const roundedDonePoints = roundPoints(donePoints);
  const totalItems = items.length;
  const unfinishedItems = totalItems - doneItems;
  const mode: "points" | "items" = roundedTotalPoints > 0 ? "points" : "items";

  const percent = mode === "points"
    ? Math.min(100, Math.round((roundedDonePoints / roundedTotalPoints) * 100))
    : totalItems > 0
      ? Math.min(100, Math.round((doneItems / totalItems) * 100))
      : 0;

  return {
    totalItems,
    doneItems,
    unfinishedItems,
    totalPoints: roundedTotalPoints,
    donePoints: roundedDonePoints,
    estimatedItems,
    mode,
    percent,
  };
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
  );
}

export function validateSprintDateRange(startsOn: string | null, endsOn: string | null): string | null {
  if (startsOn && !isValidIsoDate(startsOn)) return "Start date must be a valid YYYY-MM-DD date.";
  if (endsOn && !isValidIsoDate(endsOn)) return "End date must be a valid YYYY-MM-DD date.";
  if (startsOn && endsOn && endsOn < startsOn) return "End date must be on or after the start date.";
  return null;
}

export function computeDaysLeft(endsOn: string | null, today: Date = new Date()): DaysLeftInfo | null {
  if (!endsOn || !isValidIsoDate(endsOn)) return null;
  const [endYear, endMonth, endDay] = endsOn.split("-").map(Number) as [number, number, number];
  const endUtc = Date.UTC(endYear, endMonth - 1, endDay);
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((endUtc - todayUtc) / 86_400_000);

  if (days > 1) return { days, label: `${days} days left`, isOverdue: false, isToday: false };
  if (days === 1) return { days, label: "1 day left", isOverdue: false, isToday: false };
  if (days === 0) return { days, label: "Ends today", isOverdue: false, isToday: true };
  if (days === -1) return { days, label: "1 day overdue", isOverdue: true, isToday: false };
  return { days, label: `${Math.abs(days)} days overdue`, isOverdue: true, isToday: false };
}

export function formatShortDate(isoDate: string | null): string | null {
  if (!isoDate || !isValidIsoDate(isoDate)) return null;
  const [year, month, day] = isoDate.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Coordinates optimistic card moves per item so two rapid moves of the same
 * card are sent strictly in order, intermediate superseded moves are coalesced,
 * and out-of-order server responses never overwrite a newer local move.
 */
export interface MoveQueueHandlers<TItem extends Pick<WorkItem, "id" | "status" | "sortOrder">> {
  getItem: (itemId: string) => TItem | undefined;
  applyOptimistic: (itemId: string, target: MoveTarget) => void;
  applyConfirmed: (item: TItem) => void;
  rollback: (itemId: string, snapshot: TItem) => void;
  persist: (itemId: string, target: MoveTarget) => Promise<TItem>;
  onSettled?: (itemId: string, item: TItem) => void;
  onError?: (itemId: string, error: unknown) => void;
}

interface ItemMoveState<TItem> {
  inFlight: boolean;
  lastConfirmed: TItem;
  latestTarget: MoveTarget;
  queued: MoveTarget | null;
}

export function createBoardMoveCoordinator<TItem extends Pick<WorkItem, "id" | "status" | "sortOrder">>(
  handlers: MoveQueueHandlers<TItem>,
) {
  const states = new Map<string, ItemMoveState<TItem>>();

  function hasPending(itemId: string): boolean {
    return states.has(itemId);
  }

  function getPendingTarget(itemId: string): MoveTarget | null {
    return states.get(itemId)?.latestTarget ?? null;
  }

  async function drain(itemId: string, initialTarget: MoveTarget): Promise<void> {
    let currentTarget: MoveTarget | null = initialTarget;

    while (currentTarget) {
      const state = states.get(itemId);
      if (!state) return;
      state.inFlight = true;
      state.queued = null;

      try {
        const confirmed = await handlers.persist(itemId, currentTarget);
        state.lastConfirmed = confirmed;

        if (state.queued) {
          // A newer move happened while this PATCH was in flight.
          // Do not overwrite the newer optimistic UI state; flush the newer target next.
          currentTarget = state.queued;
          continue;
        }

        states.delete(itemId);
        handlers.applyConfirmed(confirmed);
        handlers.onSettled?.(itemId, confirmed);
        return;
      } catch (error) {
        handlers.onError?.(itemId, error);

        if (state.queued) {
          // Still attempt the newer user intent before giving up.
          currentTarget = state.queued;
          continue;
        }

        const snapshot = state.lastConfirmed;
        states.delete(itemId);
        handlers.rollback(itemId, snapshot);
        return;
      }
    }
  }

  function enqueue(itemId: string, target: MoveTarget): Promise<void> {
    const existing = states.get(itemId);
    if (existing) {
      existing.latestTarget = target;
      existing.queued = target;
      handlers.applyOptimistic(itemId, target);
      return Promise.resolve();
    }

    const current = handlers.getItem(itemId);
    if (!current) return Promise.resolve();

    states.set(itemId, {
      inFlight: true,
      lastConfirmed: { ...current },
      latestTarget: target,
      queued: null,
    });
    handlers.applyOptimistic(itemId, target);
    return drain(itemId, target);
  }

  /**
   * Merges freshly fetched server items with any currently in-flight local
   * optimistic moves so background refetches don't clobber active drags.
   */
  function mergeServerItems(fetched: readonly TItem[]): TItem[] {
    return fetched.map((item) => {
      const state = states.get(item.id);
      if (!state) return item;
      return {
        ...item,
        status: state.latestTarget.status,
        sortOrder: state.latestTarget.sortOrder,
      };
    });
  }

  return {
    enqueue,
    hasPending,
    getPendingTarget,
    mergeServerItems,
  };
}
