import { and, eq } from "drizzle-orm";
import { db, schema } from "#server/db";

export default defineEventHandler(async (event) => {
  const { user, workspace } = await requireWorkspace(event, "member");

  await db
    .delete(schema.dashboards)
    .where(and(
      eq(schema.dashboards.workspaceId, workspace.id),
      eq(schema.dashboards.userId, user.id),
    ));

  return { reset: true };
});
