import { and, asc, desc, eq, gte, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import { formatItemRef } from "#shared/utils/planning";
import type { TimeReport } from "../../../../utils/time-entries";

const reportQuerySchema = z.object({
  from: dateStringSchema,
  to: dateStringSchema,
  userId: z.string().trim().min(1).optional(),
  projectId: z.string().trim().min(1).optional(),
}).refine(
  value => value.from <= value.to,
  { message: "Start date must be on or before end date." },
);

/** Aggregates completed time entries in SQL by project/asset, person, and work item. */
export default defineEventHandler(async (event): Promise<TimeReport> => {
  const { workspace } = await requireWorkspace(event, "member");
  const query = await getValidatedQuery(event, reportQuerySchema.parse);
  const { timeEntries, projects, workItems } = schema;

  const baseWhere = and(
    eq(timeEntries.workspaceId, workspace.id),
    gte(timeEntries.entryDate, query.from),
    lte(timeEntries.entryDate, query.to),
    isNotNull(timeEntries.durationSeconds),
    query.userId ? eq(timeEntries.userId, query.userId) : undefined,
    query.projectId ? eq(timeEntries.projectId, query.projectId) : undefined,
  );

  const sumSeconds = sql<number>`coalesce(sum(${timeEntries.durationSeconds}), 0)`;
  const entryCount = sql<number>`count(*)`;

  const [totalsRows, projectRows, personRows, itemRows, withoutItemRows] = await Promise.all([
    db
      .select({ totalSeconds: sumSeconds, entryCount })
      .from(timeEntries)
      .where(baseWhere),
    db
      .select({
        projectId: projects.id,
        projectName: projects.name,
        projectKind: projects.kind,
        totalSeconds: sumSeconds,
        entryCount,
      })
      .from(timeEntries)
      .innerJoin(projects, eq(projects.id, timeEntries.projectId))
      .where(baseWhere)
      .groupBy(projects.id, projects.name, projects.kind)
      .orderBy(desc(sumSeconds), asc(projects.name)),
    db
      .select({
        userId: timeEntries.userId,
        totalSeconds: sumSeconds,
        entryCount,
      })
      .from(timeEntries)
      .where(baseWhere)
      .groupBy(timeEntries.userId)
      .orderBy(desc(sumSeconds)),
    db
      .select({
        itemId: workItems.id,
        itemNumber: workItems.number,
        itemTitle: workItems.title,
        projectId: projects.id,
        projectName: projects.name,
        projectKind: projects.kind,
        totalSeconds: sumSeconds,
        entryCount,
      })
      .from(timeEntries)
      .innerJoin(workItems, eq(workItems.id, timeEntries.workItemId))
      .leftJoin(projects, eq(projects.id, workItems.projectId))
      .where(and(baseWhere, isNotNull(timeEntries.workItemId)))
      .groupBy(
        workItems.id,
        workItems.number,
        workItems.title,
        projects.id,
        projects.name,
        projects.kind,
      )
      .orderBy(desc(sumSeconds), asc(workItems.number)),
    db
      .select({ totalSeconds: sumSeconds, entryCount })
      .from(timeEntries)
      .where(and(baseWhere, isNull(timeEntries.workItemId))),
  ]);

  const people = await loadPeople(personRows.map(row => row.userId));
  const totals = totalsRows[0];
  const withoutItem = withoutItemRows[0];

  return {
    from: query.from,
    to: query.to,
    totalSeconds: Number(totals?.totalSeconds ?? 0),
    entryCount: Number(totals?.entryCount ?? 0),
    byProject: projectRows.map(row => ({
      project: {
        id: row.projectId,
        name: row.projectName,
        kind: row.projectKind,
      },
      totalSeconds: Number(row.totalSeconds),
      entryCount: Number(row.entryCount),
    })),
    byPerson: personRows.map(row => ({
      user: people.get(row.userId) ?? { id: row.userId, name: "Unknown user", avatar: null },
      totalSeconds: Number(row.totalSeconds),
      entryCount: Number(row.entryCount),
    })),
    byItem: itemRows.map(row => ({
      workItem: {
        id: row.itemId,
        number: row.itemNumber,
        ref: formatItemRef(workspace.itemPrefix, row.itemNumber),
        title: row.itemTitle,
        project: row.projectId && row.projectName && row.projectKind
          ? { id: row.projectId, name: row.projectName, kind: row.projectKind }
          : null,
      },
      totalSeconds: Number(row.totalSeconds),
      entryCount: Number(row.entryCount),
    })),
    withoutItem: {
      totalSeconds: Number(withoutItem?.totalSeconds ?? 0),
      entryCount: Number(withoutItem?.entryCount ?? 0),
    },
  };
});
