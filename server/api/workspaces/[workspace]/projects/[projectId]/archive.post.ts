import { and, eq } from "drizzle-orm";
import { db, schema } from "#server/db";
import type { Project } from "#shared/types/planning";

export default defineEventHandler(async (event): Promise<Project> => {
  const { workspace } = await requireWorkspace(event, "member");
  const projectId = getRouterParam(event, "projectId") ?? "";
  const existing = await requireProject(workspace.id, projectId);

  const now = new Date();
  const [updated] = await db
    .update(schema.projects)
    .set({
      archivedAt: existing.archivedAt ?? now,
      updatedAt: now,
    })
    .where(and(eq(schema.projects.id, existing.id), eq(schema.projects.workspaceId, workspace.id)))
    .returning();

  if (!updated) throw createError({ statusCode: 404, message: "Project not found." });

  const people = await loadPeople([updated.leadUserId]);
  return mapProjectRow(updated, people);
});
