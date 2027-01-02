import { and, asc, eq, gte, isNotNull, lte } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import { buildTimeReportCsv } from "~/components/time/-helpers";

const exportQuerySchema = z.object({
  from: dateStringSchema,
  to: dateStringSchema,
  userId: z.string().trim().min(1).optional(),
  projectId: z.string().trim().min(1).optional(),
}).refine(
  value => value.from <= value.to,
  { message: "Start date must be on or before end date." },
);

/** Exports completed time entries in a date range as a formula-safe CSV file. */
export default defineEventHandler(async (event) => {
  const { workspace } = await requireWorkspace(event, "member");
  const query = await getValidatedQuery(event, exportQuerySchema.parse);
  const { timeEntries } = schema;

  const rows = await db
    .select()
    .from(timeEntries)
    .where(and(
      eq(timeEntries.workspaceId, workspace.id),
      gte(timeEntries.entryDate, query.from),
      lte(timeEntries.entryDate, query.to),
      isNotNull(timeEntries.durationSeconds),
      query.userId ? eq(timeEntries.userId, query.userId) : undefined,
      query.projectId ? eq(timeEntries.projectId, query.projectId) : undefined,
    ))
    .orderBy(asc(timeEntries.entryDate), asc(timeEntries.createdAt));

  const entries = await mapTimeEntries(workspace, rows);
  const csv = buildTimeReportCsv(
    entries.map(entry => ({
      entryDate: entry.entryDate,
      personName: entry.user.name,
      projectName: entry.project.name,
      projectKind: entry.project.kind,
      workItemRef: entry.workItem?.ref ?? null,
      workItemTitle: entry.workItem?.title ?? null,
      note: entry.note,
      durationSeconds: entry.durationSeconds ?? 0,
    })),
  );

  const safeSlug = workspace.slug.replace(/[^a-z0-9-]/gi, "-");
  setHeader(event, "Content-Type", "text/csv; charset=utf-8");
  setHeader(event, "Content-Disposition", `attachment; filename="${safeSlug}-time-${query.from}-to-${query.to}.csv"`);
  setHeader(event, "X-Content-Type-Options", "nosniff");
  return csv;
});
