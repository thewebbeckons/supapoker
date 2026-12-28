import { and, eq } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import type { ProjectUpdate } from "#shared/types/planning";
import { PROJECT_HEALTHS } from "#shared/utils/planning";

const createUpdateSchema = z.object({
  health: z.enum(PROJECT_HEALTHS),
  body: z.string().trim().min(1, "Update text is required.").max(10_000, "Update text is too long."),
}).strict();

export default defineEventHandler(async (event): Promise<ProjectUpdate> => {
  const { user, workspace } = await requireWorkspace(event, "member");
  const projectId = getRouterParam(event, "projectId") ?? "";
  const project = await requireProject(workspace.id, projectId);
  const body = await readValidatedBody(event, createUpdateSchema.parse);

  const now = new Date();
  const id = crypto.randomUUID();

  // Insert the update and set the project's health atomically in one D1 batch.
  const [insertedRows] = await db.batch([
    db
      .insert(schema.projectUpdates)
      .values({
        id,
        projectId: project.id,
        authorUserId: user.id,
        health: body.health,
        body: body.body,
        createdAt: now,
      })
      .returning(),
    db
      .update(schema.projects)
      .set({
        health: body.health,
        updatedAt: now,
      })
      .where(and(eq(schema.projects.id, project.id), eq(schema.projects.workspaceId, workspace.id))),
  ]);

  const people = await loadPeople([user.id]);
  setResponseStatus(event, 201);
  return mapProjectUpdateRow(insertedRows[0]!, people);
});
