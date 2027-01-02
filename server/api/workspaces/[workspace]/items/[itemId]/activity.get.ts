import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "#server/db";
import type { WorkItemActivity } from "#shared/types/planning";

export default defineEventHandler(async (event): Promise<WorkItemActivity[]> => {
  const { workspace } = await requireWorkspace(event);
  const item = await requireWorkItem(workspace.id, getRouterParam(event, "itemId") ?? "");
  const { workItemActivity: activity, workItems } = schema;
  const rows = await db.select({ entry: activity }).from(activity)
    .innerJoin(workItems, eq(workItems.id, activity.workItemId))
    .where(and(eq(workItems.workspaceId, workspace.id), eq(activity.workItemId, item.id)))
    .orderBy(desc(activity.createdAt), desc(activity.id));
  const people = await loadPeople(rows.map(({ entry }) => entry.actorUserId));
  return rows.map(({ entry }) => ({
    id: entry.id, kind: entry.kind, body: entry.body,
    fromValue: entry.fromValue, toValue: entry.toValue,
    actor: entry.actorUserId ? people.get(entry.actorUserId) ?? null : null,
    createdAt: entry.createdAt.toISOString(),
  }));
});
