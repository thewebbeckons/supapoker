import { and, desc, eq, gte, isNotNull, lte } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import type { TimeEntry } from "#shared/types/planning";

const listQuerySchema = z.object({
  from: dateStringSchema.optional(),
  to: dateStringSchema.optional(),
  userId: z.string().trim().min(1).optional(),
  projectId: z.string().trim().min(1).optional(),
  workItemId: z.string().trim().min(1).optional(),
  includeRunning: z.enum(["true", "false"]).default("true"),
  limit: z.coerce.number().int().min(1).max(1000).default(500),
}).refine(
  value => !value.from || !value.to || value.from <= value.to,
  { message: "Start date must be on or before end date." },
);

/** Lists time entries in this workspace, filtered by date range, person, project, or item. */
export default defineEventHandler(async (event): Promise<TimeEntry[]> => {
  const { workspace } = await requireWorkspace(event, "member");
  const query = await getValidatedQuery(event, listQuerySchema.parse);
  const { timeEntries } = schema;

  const rows = await db
    .select()
    .from(timeEntries)
    .where(and(
      eq(timeEntries.workspaceId, workspace.id),
      query.from ? gte(timeEntries.entryDate, query.from) : undefined,
      query.to ? lte(timeEntries.entryDate, query.to) : undefined,
      query.userId ? eq(timeEntries.userId, query.userId) : undefined,
      query.projectId ? eq(timeEntries.projectId, query.projectId) : undefined,
      query.workItemId ? eq(timeEntries.workItemId, query.workItemId) : undefined,
      query.includeRunning === "false" ? isNotNull(timeEntries.durationSeconds) : undefined,
    ))
    .orderBy(desc(timeEntries.entryDate), desc(timeEntries.createdAt))
    .limit(query.limit);

  return mapTimeEntries(workspace, rows);
});
