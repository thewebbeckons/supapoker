import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "#server/db";

export default defineEventHandler(async event => {
  const { workspace } = await requireWorkspace(event);
  const w = schema.workItems;
  const rows = await db.select({ id: w.id, number: w.number, title: w.title }).from(w)
    .where(and(eq(w.workspaceId, workspace.id), eq(w.status, "backlog"), isNull(w.estimate), isNull(w.pokerStoryId)))
    .orderBy(w.sortOrder);
  return rows;
});
