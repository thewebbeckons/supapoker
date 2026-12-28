import { desc, eq } from "drizzle-orm";
import { db, schema } from "#server/db";
import type { ProjectUpdate } from "#shared/types/planning";

export default defineEventHandler(async (event): Promise<ProjectUpdate[]> => {
  const { workspace } = await requireWorkspace(event, "member");
  const projectId = getRouterParam(event, "projectId") ?? "";
  const project = await requireProject(workspace.id, projectId);

  const rows = await db
    .select()
    .from(schema.projectUpdates)
    .where(eq(schema.projectUpdates.projectId, project.id))
    .orderBy(desc(schema.projectUpdates.createdAt), desc(schema.projectUpdates.id))
    .limit(100);

  if (!rows.length) return [];

  const people = await loadPeople(rows.map(row => row.authorUserId));
  return rows.map(row => mapProjectUpdateRow(row, people));
});
