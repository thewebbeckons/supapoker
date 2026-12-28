import { and, count, eq, isNull, ne, sql } from "drizzle-orm";
import { db, schema } from "#server/db";

/** Live counts beside each workflow stage in the sidebar. */
export default defineEventHandler(async (event) => {
  const { workspace } = await requireWorkspace(event);
  const [statusRows, unestimated, reviews] = await Promise.all([
    db
      .select({ status: schema.workItems.status, total: count() })
      .from(schema.workItems)
      .leftJoin(schema.sprints, eq(schema.sprints.id, schema.workItems.sprintId))
      .where(and(
        eq(schema.workItems.workspaceId, workspace.id),
        ne(schema.workItems.status, "declined"),
        sql`(${schema.workItems.sprintId} is null or ${schema.sprints.status} = 'active')`,
      ))
      .groupBy(schema.workItems.status),
    db
      .select({ total: count() })
      .from(schema.workItems)
      .where(and(
        eq(schema.workItems.workspaceId, workspace.id),
        eq(schema.workItems.status, "backlog"),
        isNull(schema.workItems.estimate),
      )),
    db
      .select({ total: count() })
      .from(schema.pullRequests)
      .where(and(eq(schema.pullRequests.workspaceId, workspace.id), eq(schema.pullRequests.state, "open"))),
  ]);

  const byStatus = Object.fromEntries(statusRows.map(row => [row.status, row.total]));
  return {
    triage: byStatus.triage ?? 0,
    backlog: byStatus.backlog ?? 0,
    planning: unestimated[0]?.total ?? 0,
    board: (byStatus.todo ?? 0) + (byStatus.in_progress ?? 0) + (byStatus.in_review ?? 0),
    review: reviews[0]?.total ?? 0,
  };
});
