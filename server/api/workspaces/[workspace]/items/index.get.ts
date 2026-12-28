import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import { WORK_ITEM_STATUSES } from "#shared/utils/planning";

const listQuerySchema = z.object({
  /** Comma-separated statuses. */
  status: z.string().optional().transform(value => value?.split(",").filter(Boolean)).pipe(z.array(z.enum(WORK_ITEM_STATUSES)).optional()),
  projectId: z.string().optional(),
  sprintId: z.string().optional(),
  assigneeUserId: z.string().optional(),
  number: z.coerce.number().int().positive().optional(),
  unestimated: z.enum(["true", "false"]).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(500),
});

export default defineEventHandler(async (event) => {
  const { workspace } = await requireWorkspace(event);
  const query = await getValidatedQuery(event, listQuerySchema.parse);
  const { workItems } = schema;

  const rows = await db
    .select()
    .from(workItems)
    .where(and(
      eq(workItems.workspaceId, workspace.id),
      query.status?.length ? inArray(workItems.status, query.status) : undefined,
      query.projectId ? eq(workItems.projectId, query.projectId) : undefined,
      query.sprintId ? eq(workItems.sprintId, query.sprintId) : undefined,
      query.assigneeUserId ? eq(workItems.assigneeUserId, query.assigneeUserId) : undefined,
      query.number ? eq(workItems.number, query.number) : undefined,
      query.unestimated === "true" ? isNull(workItems.estimate) : undefined,
    ))
    .orderBy(asc(workItems.sortOrder), asc(workItems.number))
    .limit(query.limit);

  return mapWorkItems(workspace, rows);
});
