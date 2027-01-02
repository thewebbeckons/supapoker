import { and, eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { db, schema } from "#server/db";
import {
  chunkList,
  planPlannedSprintDeletion,
  SPRINT_ACTIVITY_INSERT_CHUNK_SIZE,
  SPRINT_BATCH_STATEMENT_LIMIT,
  SPRINT_ITEM_UPDATE_CHUNK_SIZE,
} from "./-helpers";

export default defineEventHandler(async (event) => {
  const { user, workspace } = await requireWorkspace(event);
  const sprintId = getRouterParam(event, "sprintId") ?? "";

  const sprint = await db.query.sprints.findFirst({
    where: and(eq(schema.sprints.workspaceId, workspace.id), eq(schema.sprints.id, sprintId)),
  });
  if (!sprint) {
    throw createError({ statusCode: 404, message: "Sprint not found." });
  }
  if (sprint.status !== "planned") {
    throw createError({ statusCode: 409, message: "Only planned sprints can be deleted." });
  }

  const items = await db
    .select({
      id: schema.workItems.id,
      status: schema.workItems.status,
      sprintId: schema.workItems.sprintId,
    })
    .from(schema.workItems)
    .where(and(
      eq(schema.workItems.workspaceId, workspace.id),
      eq(schema.workItems.sprintId, sprint.id),
    ));

  const plan = planPlannedSprintDeletion(items, sprint.id);
  const now = new Date();

  const itemUpdateStatements: BatchItem<"sqlite">[] = chunkList(plan.itemIds, SPRINT_ITEM_UPDATE_CHUNK_SIZE).map(ids =>
    db
      .update(schema.workItems)
      .set({
        status: "backlog",
        sprintId: null,
        completedAt: null,
        updatedAt: now,
      })
      .where(and(
        eq(schema.workItems.workspaceId, workspace.id),
        eq(schema.workItems.sprintId, sprint.id),
        inArray(schema.workItems.id, ids),
        sql`exists (select 1 from ${schema.sprints} where ${schema.sprints.id} = ${sprint.id} and ${schema.sprints.status} = 'planned')`,
      )),
  );

  // Catches anything added to the sprint since it was read above.
  itemUpdateStatements.push(
    db
      .update(schema.workItems)
      .set({ status: "backlog", sprintId: null, completedAt: null, updatedAt: now })
      .where(and(
        eq(schema.workItems.workspaceId, workspace.id),
        eq(schema.workItems.sprintId, sprint.id),
        sql`exists (select 1 from ${schema.sprints} where ${schema.sprints.id} = ${sprint.id} and ${schema.sprints.status} = 'planned')`,
      )),
  );

  const deleteStatement = db
    .delete(schema.sprints)
    .where(and(
      eq(schema.sprints.id, sprint.id),
      eq(schema.sprints.workspaceId, workspace.id),
      eq(schema.sprints.status, "planned"),
    ))
    .returning({ id: schema.sprints.id });

  const activityStatements: BatchItem<"sqlite">[] = chunkList(plan.activityRows, SPRINT_ACTIVITY_INSERT_CHUNK_SIZE).map(rows =>
    db.insert(schema.workItemActivity).values(
      rows.map(row => ({
        id: crypto.randomUUID(),
        workItemId: row.workItemId,
        actorUserId: user.id,
        kind: row.kind,
        fromValue: row.fromValue,
        toValue: row.toValue,
        createdAt: now,
      })),
    ),
  );

  // Commit all item moves and sprint deletion atomically in the first batch.
  const remainingSlots = Math.max(0, SPRINT_BATCH_STATEMENT_LIMIT - itemUpdateStatements.length - 1);
  const firstActivitySlice = activityStatements.slice(0, remainingSlots);
  const trailingActivitySlices = chunkList(
    activityStatements.slice(remainingSlots),
    SPRINT_BATCH_STATEMENT_LIMIT,
  );

  const firstBatchStatements: BatchItem<"sqlite">[] = [
    ...itemUpdateStatements,
    deleteStatement,
    ...firstActivitySlice,
  ];
  const results = await db.batch(firstBatchStatements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
  const deletedRows = results[itemUpdateStatements.length] as Array<{ id: string }> | undefined;

  if (!deletedRows?.length) {
    throw createError({ statusCode: 409, message: "Only planned sprints can be deleted." });
  }

  for (const slice of trailingActivitySlices) {
    if (slice.length > 0) {
      await db.batch(slice as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
    }
  }

  return {
    id: sprint.id,
    movedToBacklogCount: plan.itemIds.length,
  };
});
