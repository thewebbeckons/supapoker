import { and, eq } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import type { TimeEntry } from "#shared/types/planning";

const updateEntrySchema = z.object({
  entryDate: dateStringSchema,
  durationSeconds: durationSecondsSchema,
  projectId: z.string().trim().min(1, "Project is required."),
  workItemId: z.string().trim().min(1).nullable(),
  note: optionalNoteSchema,
}).partial().strict().refine(value => Object.keys(value).length > 0, "Nothing to update.");

/** Edits a time entry. Members can edit their own; admins and owners can edit anyone's. */
export default defineEventHandler(async (event): Promise<TimeEntry> => {
  const { user, workspace, role } = await requireWorkspace(event, "member");
  const entryId = getRouterParam(event, "entryId") ?? "";
  const entry = await requireTimeEntryInWorkspace(workspace.id, entryId);
  assertCanModifyTimeEntry(entry, user.id, role, "edit");

  const patch = await readValidatedBody(event, updateEntrySchema.parse);

  if (entry.durationSeconds === null && patch.durationSeconds !== undefined) {
    throw createError({
      statusCode: 409,
      message: "Stop the running timer before changing its duration.",
    });
  }

  const nextProjectId = patch.projectId ?? entry.projectId;
  const nextWorkItemId = patch.workItemId === undefined ? entry.workItemId : patch.workItemId;

  if (patch.projectId !== undefined) {
    await requireProject(workspace.id, nextProjectId);
  }
  if (patch.projectId !== undefined || patch.workItemId !== undefined) {
    await validateWorkItemForProject(workspace.id, nextProjectId, nextWorkItemId);
  }

  const [updated] = await db
    .update(schema.timeEntries)
    .set({
      ...(patch.entryDate !== undefined ? { entryDate: patch.entryDate } : {}),
      ...(patch.durationSeconds !== undefined ? { durationSeconds: patch.durationSeconds } : {}),
      ...(patch.projectId !== undefined ? { projectId: nextProjectId } : {}),
      ...(patch.workItemId !== undefined ? { workItemId: nextWorkItemId } : {}),
      ...(patch.note !== undefined ? { note: patch.note } : {}),
      updatedAt: new Date(),
    })
    .where(and(
      eq(schema.timeEntries.workspaceId, workspace.id),
      eq(schema.timeEntries.id, entry.id),
    ))
    .returning();

  if (!updated) {
    throw createError({ statusCode: 404, message: "Time entry not found." });
  }

  return mapTimeEntry(workspace, updated);
});
