import { and, count, eq, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "#server/db";

export interface SprintSummary {
  sprintId: string;
  totalItems: number;
  doneItems: number;
  unfinishedItems: number;
  totalPoints: number;
  donePoints: number;
}

function roundPoints(value: number) {
  return Math.round(value * 100) / 100;
}

export default defineEventHandler(async (event): Promise<Record<string, SprintSummary>> => {
  const { workspace } = await requireWorkspace(event);
  const { workItems } = schema;

  const rows = await db
    .select({
      sprintId: workItems.sprintId,
      totalItems: count(),
      doneItems: sql<number>`coalesce(sum(case when ${workItems.status} = 'done' then 1 else 0 end), 0)`,
      totalPoints: sql<number>`coalesce(sum(${workItems.estimate}), 0)`,
      donePoints: sql<number>`coalesce(sum(case when ${workItems.status} = 'done' then ${workItems.estimate} else 0 end), 0)`,
    })
    .from(workItems)
    .where(and(
      eq(workItems.workspaceId, workspace.id),
      isNotNull(workItems.sprintId),
    ))
    .groupBy(workItems.sprintId);

  const result: Record<string, SprintSummary> = {};
  for (const row of rows) {
    if (!row.sprintId) continue;
    const totalItems = Number(row.totalItems ?? 0);
    const doneItems = Number(row.doneItems ?? 0);
    result[row.sprintId] = {
      sprintId: row.sprintId,
      totalItems,
      doneItems,
      unfinishedItems: Math.max(0, totalItems - doneItems),
      totalPoints: roundPoints(Number(row.totalPoints ?? 0)),
      donePoints: roundPoints(Number(row.donePoints ?? 0)),
    };
  }

  return result;
});
