import { isBoardStatus, type WorkItemStatus } from "./planning.ts";

export interface WorkItemPlacement {
  status: WorkItemStatus;
  sprintId: string | null;
}

/** `sprint-required` means the board was asked for but no sprint is running. */
export type PlacementResult =
  | { ok: true; placement: WorkItemPlacement }
  | { ok: false; reason: "sprint-required" };

/**
 * Resolves a requested status and/or sprint change into a valid pair, holding
 * the invariant that board items always have a sprint and other items never do.
 * An explicit status wins over what the sprint change would imply.
 */
export function resolvePlacement(
  current: WorkItemPlacement,
  requested: { status?: WorkItemStatus; sprintId?: string | null },
  activeSprintId: string | null,
): PlacementResult {
  let status = requested.status ?? current.status;

  if (requested.status === undefined && requested.sprintId !== undefined) {
    if (requested.sprintId && !isBoardStatus(status)) status = "todo";
    if (!requested.sprintId && isBoardStatus(status)) status = "backlog";
  }

  if (!isBoardStatus(status)) return { ok: true, placement: { status, sprintId: null } };

  const sprintId = requested.sprintId ?? current.sprintId ?? activeSprintId;
  if (!sprintId) return { ok: false, reason: "sprint-required" };
  return { ok: true, placement: { status, sprintId } };
}
