import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, schema } from "hub:db";
import { z } from "zod";
import type { ProjectRef, TimeEntry } from "#shared/types/planning";
import { formatItemRef, hasWorkspaceRole, type WorkspaceRole } from "#shared/utils/planning";
import {
  isValidDateString,
  MAX_ENTRY_SECONDS,
  MIN_ENTRY_SECONDS,
  type TimeReport,
} from "~/components/time/-helpers";
import type { WorkspaceRow } from "./workspace";

export type { TimeReport };
export type TimeEntryRow = typeof schema.timeEntries.$inferSelect;

export interface RunningTimerWorkspace {
  id: string;
  name: string;
  slug: string;
}

export interface RunningTimer extends TimeEntry {
  workspace: RunningTimerWorkspace;
}

export const dateStringSchema = z
  .string()
  .trim()
  .refine(isValidDateString, "Use a real YYYY-MM-DD calendar date.");

export const durationSecondsSchema = z
  .number()
  .int("Duration must be in whole seconds.")
  .min(MIN_ENTRY_SECONDS, "Duration must be at least 1 minute.")
  .max(MAX_ENTRY_SECONDS, "Duration can't exceed 24 hours.");

export const optionalNoteSchema = z
  .string()
  .trim()
  .max(1000, "Note must be 1,000 characters or fewer.")
  .nullable()
  .optional()
  .transform(value => (value === undefined ? undefined : value || null));

/** Resolves a workspace by slug for a specific user (used by non-workspace-scoped timer routes). */
export async function requireWorkspaceAccessBySlug(
  userId: string,
  slug: string,
  minimum: WorkspaceRole = "member",
): Promise<{ workspace: WorkspaceRow; role: WorkspaceRole }> {
  const [row] = await db
    .select({ workspace: schema.workspaces, role: schema.workspaceMembers.role })
    .from(schema.workspaces)
    .innerJoin(schema.workspaceMembers, and(
      eq(schema.workspaceMembers.workspaceId, schema.workspaces.id),
      eq(schema.workspaceMembers.userId, userId),
    ))
    .where(eq(schema.workspaces.slug, slug))
    .limit(1);

  if (!row) {
    throw createError({ statusCode: 404, message: "Workspace not found." });
  }
  if (!hasWorkspaceRole(row.role, minimum)) {
    throw createError({ statusCode: 403, message: "Your role can't do that in this workspace." });
  }

  return { workspace: row.workspace, role: row.role };
}

export async function requireTimeEntryInWorkspace(workspaceId: string, entryId: string): Promise<TimeEntryRow> {
  const entry = await db.query.timeEntries.findFirst({
    where: and(
      eq(schema.timeEntries.workspaceId, workspaceId),
      eq(schema.timeEntries.id, entryId),
    ),
  });
  if (!entry) {
    throw createError({ statusCode: 404, message: "Time entry not found." });
  }
  return entry;
}

export function assertCanModifyTimeEntry(
  entry: TimeEntryRow,
  userId: string,
  role: WorkspaceRole,
  action: "edit" | "delete",
) {
  if (entry.userId !== userId && !hasWorkspaceRole(role, "admin")) {
    throw createError({
      statusCode: 403,
      message: action === "edit"
        ? "You can only edit your own time entries."
        : "You can only delete your own time entries.",
    });
  }
}

/**
 * Verifies a work item belongs to the workspace and, if it already has a
 * project, that it matches the entry's project.
 */
export async function validateWorkItemForProject(
  workspaceId: string,
  projectId: string,
  workItemId: string | null | undefined,
) {
  if (!workItemId) return null;
  const item = await requireWorkItem(workspaceId, workItemId);
  if (item.projectId && item.projectId !== projectId) {
    throw createError({
      statusCode: 400,
      message: "That work item belongs to a different project.",
    });
  }
  return item;
}

export async function mapTimeEntries(workspace: Pick<WorkspaceRow, "id" | "itemPrefix">, rows: TimeEntryRow[]): Promise<TimeEntry[]> {
  if (!rows.length) return [];

  const projectIds = [...new Set(rows.map(row => row.projectId))];
  const workItemIds = [...new Set(rows.map(row => row.workItemId).filter((id): id is string => Boolean(id)))];

  const [people, projectChunks, itemChunks] = await Promise.all([
    loadPeople(rows.map(row => row.userId)),
    Promise.all(chunk(projectIds, D1_MAX_BOUND_PARAMETERS - 10).map(ids =>
      db
        .select({ id: schema.projects.id, name: schema.projects.name, kind: schema.projects.kind })
        .from(schema.projects)
        .where(inArray(schema.projects.id, ids)))),
    Promise.all(chunk(workItemIds, D1_MAX_BOUND_PARAMETERS - 10).map(ids =>
      db
        .select({
          id: schema.workItems.id,
          number: schema.workItems.number,
          title: schema.workItems.title,
        })
        .from(schema.workItems)
        .where(inArray(schema.workItems.id, ids)))),
  ]);

  const projectMap = new Map<string, ProjectRef>(projectChunks.flat().map(p => [p.id, p]));
  const itemMap = new Map(itemChunks.flat().map(item => [item.id, item]));

  return rows.map((row) => {
    const item = row.workItemId ? itemMap.get(row.workItemId) : undefined;
    return {
      id: row.id,
      user: people.get(row.userId) ?? { id: row.userId, name: "Unknown user", avatar: null },
      project: projectMap.get(row.projectId) ?? { id: row.projectId, name: "Unknown project", kind: "project" },
      workItem: item
        ? {
            id: item.id,
            ref: formatItemRef(workspace.itemPrefix, item.number),
            title: item.title,
          }
        : null,
      note: row.note,
      entryDate: row.entryDate,
      startedAt: row.startedAt ? row.startedAt.toISOString() : null,
      durationSeconds: row.durationSeconds,
    };
  });
}

export async function mapTimeEntry(workspace: Pick<WorkspaceRow, "id" | "itemPrefix">, row: TimeEntryRow): Promise<TimeEntry> {
  return (await mapTimeEntries(workspace, [row]))[0]!;
}

/** Maps a single entry from any workspace, attaching safe workspace metadata. */
export async function mapEntryWithWorkspace(row: TimeEntryRow): Promise<RunningTimer> {
  const workspace = await db.query.workspaces.findFirst({
    where: eq(schema.workspaces.id, row.workspaceId),
    columns: {
      id: true,
      name: true,
      slug: true,
      itemPrefix: true,
    },
  });
  if (!workspace) {
    throw createError({ statusCode: 404, message: "Workspace not found." });
  }
  const entry = await mapTimeEntry(workspace, row);
  return {
    ...entry,
    workspace: {
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
    },
  };
}

function errorText(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (current instanceof Error) {
      parts.push(current.message);
      current = current.cause;
    } else if (typeof current === "object" && current !== null) {
      const record = current as { message?: unknown; cause?: unknown };
      if (typeof record.message === "string") parts.push(record.message);
      current = record.cause;
    } else {
      parts.push(String(current));
      break;
    }
  }
  return parts.join(" ");
}

export function isSqliteConcurrencyError(error: unknown): boolean {
  const message = errorText(error);
  return (
    message.includes("UNIQUE constraint failed")
    || message.includes("SQLITE_CONSTRAINT")
    || message.includes("SQLITE_BUSY")
    || message.includes("database is locked")
    || message.includes("time_entries_one_running_idx")
  );
}

/**
 * Stops any running timer for the caller and starts a new one atomically via
 * `db.batch`. Retries once on a SQLite unique/busy collision and maps any
 * lingering contention to 409 rather than 500.
 */
export async function startTimerAtomically(params: {
  userId: string;
  workspace: WorkspaceRow;
  projectId: string;
  workItemId: string | null;
  note: string | null;
  entryDate: string;
}): Promise<{ started: TimeEntryRow; stopped: TimeEntryRow | null }> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const now = new Date();
    const nowSec = Math.floor(now.getTime() / 1000);
    const id = crypto.randomUUID();

    try {
      const [stoppedRows, insertedRows] = await db.batch([
        db
          .update(schema.timeEntries)
          .set({
            durationSeconds: sql`max(0, ${nowSec} - coalesce(${schema.timeEntries.startedAt}, ${nowSec}))`,
            updatedAt: now,
          })
          .where(and(
            eq(schema.timeEntries.userId, params.userId),
            isNull(schema.timeEntries.durationSeconds),
          ))
          .returning(),
        db
          .insert(schema.timeEntries)
          .values({
            id,
            workspaceId: params.workspace.id,
            userId: params.userId,
            projectId: params.projectId,
            workItemId: params.workItemId,
            note: params.note,
            entryDate: params.entryDate,
            startedAt: now,
            durationSeconds: null,
            createdAt: now,
            updatedAt: now,
          })
          .returning(),
      ]);

      const started = insertedRows[0];
      if (!started) {
        throw createError({ statusCode: 500, message: "Couldn't start timer." });
      }
      return {
        started,
        stopped: stoppedRows[0] ?? null,
      };
    } catch (error) {
      if (isSqliteConcurrencyError(error)) {
        if (attempt === 0) continue;
        throw createError({
          statusCode: 409,
          message: "Another timer was started at the same time. Please try again.",
        });
      }
      throw error;
    }
  }

  throw createError({
    statusCode: 409,
    message: "Another timer was started at the same time. Please try again.",
  });
}

/** Computes whole seconds from `startedAt` on the server and stops a running entry. */
export async function stopRunningEntryRow(entry: TimeEntryRow, userId: string): Promise<TimeEntryRow> {
  const now = new Date();
  const nowSec = Math.floor(now.getTime() / 1000);
  const [updated] = await db
    .update(schema.timeEntries)
    .set({
      durationSeconds: sql`max(0, ${nowSec} - coalesce(${schema.timeEntries.startedAt}, ${nowSec}))`,
      updatedAt: now,
    })
    .where(and(
      eq(schema.timeEntries.id, entry.id),
      eq(schema.timeEntries.userId, userId),
      isNull(schema.timeEntries.durationSeconds),
    ))
    .returning();

  if (!updated) {
    throw createError({ statusCode: 409, message: "That timer is already stopped." });
  }
  return updated;
}
