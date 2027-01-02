import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "#server/db";

export default defineEventHandler(async event => {
  const { workspace, user } = await requireWorkspace(event, "requester");
  const items = schema.workItems;
  const rows = await db.select().from(items).where(and(
    eq(items.workspaceId, workspace.id),
    eq(items.requesterUserId, user.id),
  )).orderBy(desc(items.number));
  return mapWorkItems(workspace, rows);
});
