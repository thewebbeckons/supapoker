import { db, schema } from "#server/db";
import { z } from "zod";
import type { TimeEntry } from "#shared/types/planning";

const createEntrySchema = z.object({
  entryDate: dateStringSchema,
  durationSeconds: durationSecondsSchema,
  projectId: z.string().trim().min(1, "Project is required."),
  workItemId: z.string().trim().min(1).nullable().optional(),
  note: optionalNoteSchema,
}).strict();

/** Creates a manual time entry for the caller in this workspace. */
export default defineEventHandler(async (event): Promise<TimeEntry> => {
  const { user, workspace } = await requireWorkspace(event, "member");
  const body = await readValidatedBody(event, createEntrySchema.parse);

  const project = await requireProject(workspace.id, body.projectId);
  const workItem = await validateWorkItemForProject(workspace.id, project.id, body.workItemId);

  const now = new Date();
  const [inserted] = await db
    .insert(schema.timeEntries)
    .values({
      id: crypto.randomUUID(),
      workspaceId: workspace.id,
      userId: user.id,
      projectId: project.id,
      workItemId: workItem?.id ?? null,
      note: body.note ?? null,
      entryDate: body.entryDate,
      startedAt: null,
      durationSeconds: body.durationSeconds,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  if (!inserted) {
    throw createError({ statusCode: 500, message: "Couldn't create time entry." });
  }

  setResponseStatus(event, 201);
  return mapTimeEntry(workspace, inserted);
});
