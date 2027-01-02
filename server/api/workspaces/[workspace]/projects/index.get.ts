import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import type { Project, ProjectUpdate } from "#shared/types/planning";
import { PROJECT_KINDS, PROJECT_STATUSES } from "#shared/utils/planning";
import type { UpdateStaleness } from "../../../../utils/projects";

const listProjectsQuerySchema = z.object({
  archived: z.enum(["active", "archived", "all", "false", "true"]).default("active"),
  kind: z.enum(PROJECT_KINDS).optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  leadUserId: z.string().optional(),
});

export interface ProjectListItem extends Project {
  latestUpdate: ProjectUpdate | null;
  staleness: UpdateStaleness;
}

export default defineEventHandler(async (event): Promise<ProjectListItem[]> => {
  const { workspace } = await requireWorkspace(event, "member");
  const query = await getValidatedQuery(event, listProjectsQuerySchema.parse);

  const archivedCondition = query.archived === "all"
    ? undefined
    : query.archived === "archived" || query.archived === "true"
      ? isNotNull(schema.projects.archivedAt)
      : isNull(schema.projects.archivedAt);

  const rows = await db
    .select()
    .from(schema.projects)
    .where(and(
      eq(schema.projects.workspaceId, workspace.id),
      archivedCondition,
      query.kind ? eq(schema.projects.kind, query.kind) : undefined,
      query.status ? eq(schema.projects.status, query.status) : undefined,
      query.leadUserId === "unassigned"
        ? isNull(schema.projects.leadUserId)
        : query.leadUserId
          ? eq(schema.projects.leadUserId, query.leadUserId)
          : undefined,
    ))
    .orderBy(
      sql`case when ${schema.projects.archivedAt} is null then 0 else 1 end`,
      asc(schema.projects.name),
    );

  if (!rows.length) return [];

  const projectIds = rows.map(row => row.id);
  const latestUpdateChunks = await Promise.all(
    chunk(projectIds, D1_MAX_BOUND_PARAMETERS - 10).map((part) => {
      const ranked = db.$with("ranked_updates").as(
        db
          .select({
            id: schema.projectUpdates.id,
            projectId: schema.projectUpdates.projectId,
            authorUserId: schema.projectUpdates.authorUserId,
            health: schema.projectUpdates.health,
            body: schema.projectUpdates.body,
            createdAt: schema.projectUpdates.createdAt,
            rn: sql<number>`row_number() over (partition by ${schema.projectUpdates.projectId} order by ${schema.projectUpdates.createdAt} desc, ${schema.projectUpdates.id} desc)`.as("rn"),
          })
          .from(schema.projectUpdates)
          .where(inArray(schema.projectUpdates.projectId, part)),
      );
      return db
        .with(ranked)
        .select({
          id: ranked.id,
          projectId: ranked.projectId,
          authorUserId: ranked.authorUserId,
          health: ranked.health,
          body: ranked.body,
          createdAt: ranked.createdAt,
        })
        .from(ranked)
        .where(eq(ranked.rn, 1));
    }),
  );

  const latestRows = latestUpdateChunks.flat();
  const latestByProjectId = new Map(latestRows.map(update => [update.projectId, update]));

  const people = await loadPeople([
    ...rows.map(row => row.leadUserId),
    ...latestRows.map(update => update.authorUserId),
  ]);

  const now = new Date();
  return rows.map((row) => {
    const project = mapProjectRow(row, people);
    const latestRow = latestByProjectId.get(row.id);
    const latestUpdate = latestRow ? mapProjectUpdateRow(latestRow, people) : null;
    const staleness = getUpdateStaleness(latestUpdate?.createdAt ?? null, {
      now,
      status: row.status,
    });
    return {
      ...project,
      latestUpdate,
      staleness,
    };
  });
});
