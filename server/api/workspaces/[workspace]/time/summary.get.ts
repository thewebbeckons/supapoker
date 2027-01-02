import { and, eq, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";

const summaryQuerySchema = z.object({
  workItemId: z.string().trim().min(1).optional(),
  projectId: z.string().trim().min(1).optional(),
}).refine(
  value => Boolean(value.workItemId || value.projectId),
  { message: "Specify a workItemId or projectId." },
);

/** Returns SQL-summed completed duration for a single work item or project. */
export default defineEventHandler(async (event) => {
  const { workspace } = await requireWorkspace(event, "member");
  const query = await getValidatedQuery(event, summaryQuerySchema.parse);
  const { timeEntries } = schema;

  const [row] = await db
    .select({
      totalSeconds: sql<number>`coalesce(sum(${timeEntries.durationSeconds}), 0)`,
      entryCount: sql<number>`count(*)`,
    })
    .from(timeEntries)
    .where(and(
      eq(timeEntries.workspaceId, workspace.id),
      isNotNull(timeEntries.durationSeconds),
      query.workItemId ? eq(timeEntries.workItemId, query.workItemId) : undefined,
      query.projectId ? eq(timeEntries.projectId, query.projectId) : undefined,
    ));

  return {
    totalSeconds: Number(row?.totalSeconds ?? 0),
    entryCount: Number(row?.entryCount ?? 0),
  };
});
