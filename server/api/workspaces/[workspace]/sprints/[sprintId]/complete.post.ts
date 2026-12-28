import { and, eq, inArray, ne, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { db, schema } from "#server/db";
import { z } from "zod";
import type { Sprint } from "#shared/types/planning";
import {
  chunkList,
  planSprintCompletion,
  SPRINT_ACTIVITY_INSERT_CHUNK_SIZE,
  SPRINT_BATCH_STATEMENT_LIMIT,
  SPRINT_ITEM_UPDATE_CHUNK_SIZE,
} from "../-helpers";

const completeSprintSchema = z.object({
  moveUnfinishedToSprintId: z.string().trim().min(1).nullable().optional().default(null),
}).strict();

export interface CompleteSprintResponse {
  sprint: Sprint;
  completedCount: number;
  movedCount: number;
  movedToSprintId: string | null;
}

export default defineEventHandler(async (event): Promise<CompleteSprintResponse> => {
  const { user, workspace } = await requireWorkspace(event);
  const sprintId = getRouterParam(event, "sprintId") ?? "";

  const rawBody = await readBody(event).catch(() => ({}));
  const parsed = completeSprintSchema.safeParse(rawBody ?? {});
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      message: parsed.error.issues[0]?.message ?? "Invalid request body.",
    });
  }
  const targetSprintId = parsed.data.moveUnfinishedToSprintId ?? null;

  const sprint = await db.query.sprints.findFirst({
    where: and(eq(schema.sprints.workspaceId, workspace.id), eq(schema.sprints.id, sprintId)),
  });
  if (!sprint) {
    throw createError({ statusCode: 404, message: "Sprint not found." });
  }
  if (sprint.status !== "active") {
    throw createError({ statusCode: 409, message: "Only an active sprint can be completed." });
  }

  if (targetSprintId !== null) {
    if (targetSprintId === sprint.id) {
      throw createError({ statusCode: 400, message: "Choose a different sprint for unfinished items." });
    }
    const targetSprint = await db.query.sprints.findFirst({
      where: and(eq(schema.sprints.workspaceId, workspace.id), eq(schema.sprints.id, targetSprintId)),
    });
    if (!targetSprint) {
      throw createError({ statusCode: 404, message: "Target sprint not found." });
    }
    if (targetSprint.status !== "planned") {
      throw createError({ statusCode: 409, message: "Unfinished items can only be moved to a planned sprint." });
    }
  }

  const sprintItems = await db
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

  const plan = planSprintCompletion(sprintItems, sprint.id, targetSprintId);
  const now = new Date();

  const activeSprintGuard = sql`exists (select 1 from ${schema.sprints} where ${schema.sprints.id} = ${sprint.id} and ${schema.sprints.status} = 'active')`;
  const itemUpdateStatements: BatchItem<"sqlite">[] = [];

  for (const ids of chunkList(plan.toBacklogItemIds, SPRINT_ITEM_UPDATE_CHUNK_SIZE)) {
    itemUpdateStatements.push(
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
          ne(schema.workItems.status, "done"),
          inArray(schema.workItems.id, ids),
          activeSprintGuard,
        )),
    );
  }

  for (const ids of chunkList(plan.toPlannedSprintKeepStatusIds, SPRINT_ITEM_UPDATE_CHUNK_SIZE)) {
    itemUpdateStatements.push(
      db
        .update(schema.workItems)
        .set({
          sprintId: targetSprintId,
          updatedAt: now,
        })
        .where(and(
          eq(schema.workItems.workspaceId, workspace.id),
          eq(schema.workItems.sprintId, sprint.id),
          ne(schema.workItems.status, "done"),
          inArray(schema.workItems.id, ids),
          activeSprintGuard,
        )),
    );
  }

  for (const ids of chunkList(plan.toPlannedSprintResetToTodoIds, SPRINT_ITEM_UPDATE_CHUNK_SIZE)) {
    itemUpdateStatements.push(
      db
        .update(schema.workItems)
        .set({
          status: "todo",
          sprintId: targetSprintId,
          updatedAt: now,
        })
        .where(and(
          eq(schema.workItems.workspaceId, workspace.id),
          eq(schema.workItems.sprintId, sprint.id),
          ne(schema.workItems.status, "done"),
          inArray(schema.workItems.id, ids),
          activeSprintGuard,
        )),
    );
  }

  // Catches anything pulled into the sprint since it was read above, so no item
  // is left behind on a closed sprint.
  itemUpdateStatements.push(
    db
      .update(schema.workItems)
      .set({ status: targetSprintId ? "todo" : "backlog", sprintId: targetSprintId, updatedAt: now })
      .where(and(
        eq(schema.workItems.workspaceId, workspace.id),
        eq(schema.workItems.sprintId, sprint.id),
        ne(schema.workItems.status, "done"),
        activeSprintGuard,
      )),
  );

  const completeSprintStatement = db
    .update(schema.sprints)
    .set({
      status: "completed",
      completedAt: now,
      updatedAt: now,
    })
    .where(and(
      eq(schema.sprints.id, sprint.id),
      eq(schema.sprints.workspaceId, workspace.id),
      eq(schema.sprints.status, "active"),
    ))
    .returning();

  const activityStatements: BatchItem<"sqlite">[] = chunkList(
    plan.activityRows,
    SPRINT_ACTIVITY_INSERT_CHUNK_SIZE,
  ).map(rows =>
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

  // Atomically commit item moves + sprint completion in the first batch.
  const remainingSlots = Math.max(0, SPRINT_BATCH_STATEMENT_LIMIT - itemUpdateStatements.length - 1);
  const firstActivitySlice = activityStatements.slice(0, remainingSlots);
  const trailingActivitySlices = chunkList(
    activityStatements.slice(remainingSlots),
    SPRINT_BATCH_STATEMENT_LIMIT,
  );

  const firstBatchStatements: BatchItem<"sqlite">[] = [
    ...itemUpdateStatements,
    completeSprintStatement,
    ...firstActivitySlice,
  ];
  const results = await db.batch(firstBatchStatements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
  const completedRows = results[itemUpdateStatements.length] as Array<typeof schema.sprints.$inferSelect> | undefined;
  const completedSprint = completedRows?.[0];

  if (!completedSprint) {
    throw createError({ statusCode: 409, message: "Sprint is no longer active." });
  }

  for (const slice of trailingActivitySlices) {
    if (slice.length > 0) {
      await db.batch(slice as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
    }
  }

  return {
    sprint: mapSprint(completedSprint),
    completedCount: plan.doneItemIds.length,
    movedCount: plan.unfinishedItemIds.length,
    movedToSprintId: targetSprintId,
  };
});
