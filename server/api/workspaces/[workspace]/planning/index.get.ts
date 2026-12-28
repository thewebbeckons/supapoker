import { and, asc, desc, eq } from "drizzle-orm";
import { db, schema } from "hub:db";

export default defineEventHandler(async event => {
  const { workspace, user } = await requireWorkspace(event, "member");
  const { rooms, workItems } = schema;
  const items = await db.select().from(workItems)
    .where(and(eq(workItems.workspaceId, workspace.id), eq(workItems.status, "backlog")))
    .orderBy(asc(workItems.sortOrder));
  const recent = items.filter(item => item.estimate !== null)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()).slice(0, 10);
  return {
    items: await mapWorkItems(workspace, [...items.filter(item => item.estimate === null), ...recent]),
    rooms: await db.select({ id: rooms.id, name: rooms.name }).from(rooms)
      .where(eq(rooms.adminUserId, user.id)).orderBy(desc(rooms.updatedAt)),
  };
});
