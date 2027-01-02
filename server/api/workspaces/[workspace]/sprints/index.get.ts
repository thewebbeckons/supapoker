import { desc, eq } from "drizzle-orm";
import { db, schema } from "#server/db";
import type { Sprint } from "#shared/types/planning";

export default defineEventHandler(async (event): Promise<Sprint[]> => {
  const { workspace } = await requireWorkspace(event);
  const rows = await db
    .select()
    .from(schema.sprints)
    .where(eq(schema.sprints.workspaceId, workspace.id))
    .orderBy(desc(schema.sprints.createdAt))
    .limit(50);
  return rows.map(mapSprint);
});
