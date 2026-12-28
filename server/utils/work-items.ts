import { and, eq, inArray, max, sql } from "drizzle-orm";
import { db, schema } from "hub:db";
import type { ProjectRef, WorkItem } from "#shared/types/planning";
import {
  formatItemRef,
  type WorkItemActivityKind,
  type WorkItemPriority,
  type WorkItemStatus,
  type WorkItemType,
} from "#shared/utils/planning";
import { resolvePlacement } from "#shared/utils/work-item-rules";
import type { WorkspaceRow } from "./workspace";

export type WorkItemRow = typeof schema.workItems.$inferSelect;

/** Gap left between neighbours so a drag rewrites only the moved item. */
export const SORT_ORDER_STEP = 1024;

export interface NewWorkItem {
  title: string;
  description?: string | null;
  type?: WorkItemType;
  priority?: WorkItemPriority;
  projectId?: string | null;
}

/** Omitted fields are left alone; `null` clears. */
export interface WorkItemPatch {
  title?: string;
  description?: string | null;
  type?: WorkItemType;
  priority?: WorkItemPriority;
  status?: WorkItemStatus;
  sprintId?: string | null;
  projectId?: string | null;
  assigneeUserId?: string | null;
  estimate?: number | null;
  declineReason?: string | null;
  sortOrder?: number;
  pokerRoomId?: string | null;
  pokerStoryId?: string | null;
}

export async function requireWorkItem(workspaceId: string, itemId: string): Promise<WorkItemRow> {
  const item = await db.query.workItems.findFirst({
    where: and(eq(schema.workItems.workspaceId, workspaceId), eq(schema.workItems.id, itemId)),
  });
  if (!item) throw createError({ statusCode: 404, message: "Work item not found." });
  return item;
}

export async function getActiveSprint(workspaceId: string) {
  return await db.query.sprints.findFirst({
    where: and(eq(schema.sprints.workspaceId, workspaceId), eq(schema.sprints.status, "active")),
  }) ?? null;
}

async function nextSortOrder(workspaceId: string, status: WorkItemStatus) {
  const [row] = await db
    .select({ value: max(schema.workItems.sortOrder) })
    .from(schema.workItems)
    .where(and(eq(schema.workItems.workspaceId, workspaceId), eq(schema.workItems.status, status)));
  return (row?.value ?? 0) + SORT_ORDER_STEP;
}

/** New work always enters through triage. Accepting it is a separate step. */
export async function createWorkItem(workspace: WorkspaceRow, requesterUserId: string, input: NewWorkItem) {
  if (input.projectId) await requireProject(workspace.id, input.projectId);

  // One atomic UPDATE, so concurrent submissions can't share a number.
  const [counter] = await db
    .update(schema.workspaces)
    .set({ itemCounter: sql`${schema.workspaces.itemCounter} + 1` })
    .where(eq(schema.workspaces.id, workspace.id))
    .returning({ number: schema.workspaces.itemCounter });
  if (!counter) throw createError({ statusCode: 404, message: "Workspace not found." });

  const id = crypto.randomUUID();
  const sortOrder = await nextSortOrder(workspace.id, "triage");
  const [rows] = await db.batch([
    db.insert(schema.workItems).values({
      id,
      workspaceId: workspace.id,
      number: counter.number,
      title: input.title,
      description: input.description || null,
      type: input.type ?? "feature",
      priority: input.priority ?? "none",
      projectId: input.projectId ?? null,
      requesterUserId,
      sortOrder,
    }).returning(),
    db.insert(schema.workItemActivity).values({
      id: crypto.randomUUID(),
      workItemId: id,
      actorUserId: requesterUserId,
      kind: "created",
    }),
  ]);
  return rows[0]!;
}

/**
 * The only way to change a work item. Validates references, keeps status and
 * sprint consistent, stamps lifecycle dates, and records activity.
 *
 * Pass `actorUserId: null` for automated changes.
 */
export async function updateWorkItem(
  workspace: WorkspaceRow,
  item: WorkItemRow,
  patch: WorkItemPatch,
  actorUserId: string | null,
): Promise<WorkItemRow> {
  const [activeSprint, sprint] = await Promise.all([
    getActiveSprint(workspace.id),
    patch.sprintId
      ? db.query.sprints.findFirst({
          where: and(eq(schema.sprints.workspaceId, workspace.id), eq(schema.sprints.id, patch.sprintId)),
        })
      : null,
    patch.projectId ? requireProject(workspace.id, patch.projectId) : null,
    patch.assigneeUserId ? requireWorkspaceMember(workspace.id, patch.assigneeUserId) : null,
  ]);
  if (patch.sprintId && !sprint) throw createError({ statusCode: 404, message: "Sprint not found." });
  if (sprint?.status === "completed" && sprint.id !== item.sprintId) {
    throw createError({ statusCode: 409, message: "That sprint has already finished." });
  }

  const resolved = resolvePlacement(item, patch, activeSprint?.id ?? null);
  if (!resolved.ok) {
    throw createError({
      statusCode: 409,
      message: "Start a sprint before moving work onto the board.",
      data: { code: "SPRINT_REQUIRED" },
    });
  }

  const { status, sprintId } = resolved.placement;
  const statusChanged = status !== item.status;
  const now = new Date();
  const next: Partial<typeof schema.workItems.$inferInsert> = { ...patch, status, sprintId, updatedAt: now };

  if (statusChanged) {
    next.sortOrder = patch.sortOrder ?? await nextSortOrder(workspace.id, status);
    if (item.status === "triage") next.triagedAt = now;
    if (status === "in_progress" && !item.startedAt) next.startedAt = now;
    next.completedAt = status === "done" ? now : null;
    if (status !== "declined") next.declineReason = null;
  }

  const tracked: [WorkItemActivityKind, unknown, unknown][] = [
    ["status", item.status, status],
    ["sprint", item.sprintId, sprintId],
    ["priority", item.priority, patch.priority ?? item.priority],
    ["project", item.projectId, patch.projectId === undefined ? item.projectId : patch.projectId],
    ["assignee", item.assigneeUserId, patch.assigneeUserId === undefined ? item.assigneeUserId : patch.assigneeUserId],
    ["estimate", item.estimate, patch.estimate === undefined ? item.estimate : patch.estimate],
  ];
  const activity = tracked
    .filter(([, from, to]) => from !== to)
    .map(([kind, from, to]) => db.insert(schema.workItemActivity).values({
      id: crypto.randomUUID(),
      workItemId: item.id,
      actorUserId,
      kind,
      fromValue: from === null ? null : String(from),
      toValue: to === null ? null : String(to),
      createdAt: now,
    }));

  const [rows] = await db.batch([
    db.update(schema.workItems).set(next).where(eq(schema.workItems.id, item.id)).returning(),
    ...activity,
  ]);
  const updated = rows[0];
  if (!updated) throw createError({ statusCode: 404, message: "Work item not found." });
  return updated;
}

/** Turns rows into API items, loading people and projects in bulk. */
export async function mapWorkItems(workspace: WorkspaceRow, rows: WorkItemRow[]): Promise<WorkItem[]> {
  const projectIds = [...new Set(rows.map(row => row.projectId).filter((id): id is string => Boolean(id)))];
  const [people, projectRows] = await Promise.all([
    loadPeople(rows.flatMap(row => [row.requesterUserId, row.assigneeUserId])),
    Promise.all(chunk(projectIds, D1_MAX_BOUND_PARAMETERS - 10).map(ids =>
      db
        .select({ id: schema.projects.id, name: schema.projects.name, kind: schema.projects.kind })
        .from(schema.projects)
        .where(inArray(schema.projects.id, ids)))),
  ]);
  const projects = new Map<string, ProjectRef>(projectRows.flat().map(project => [project.id, project]));

  return rows.map(row => ({
    id: row.id,
    number: row.number,
    ref: formatItemRef(workspace.itemPrefix, row.number),
    title: row.title,
    description: row.description,
    type: row.type,
    status: row.status,
    priority: row.priority,
    sortOrder: row.sortOrder,
    project: row.projectId ? projects.get(row.projectId) ?? null : null,
    sprintId: row.sprintId,
    requester: row.requesterUserId ? people.get(row.requesterUserId) ?? null : null,
    assignee: row.assigneeUserId ? people.get(row.assigneeUserId) ?? null : null,
    estimate: row.estimate,
    declineReason: row.declineReason,
    pokerRoomId: row.pokerRoomId,
    pokerStoryId: row.pokerStoryId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function mapWorkItem(workspace: WorkspaceRow, row: WorkItemRow): Promise<WorkItem> {
  return (await mapWorkItems(workspace, [row]))[0]!;
}
