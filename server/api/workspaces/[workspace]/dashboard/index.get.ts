import { and, asc, eq, gte, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { db, schema } from "#server/db";
import type { DashboardConfig, Project, ProjectRef, ProjectUpdate } from "#shared/types/planning";
import type { ProjectHealth, ProjectStatus } from "#shared/utils/planning";
import type { ProjectProgress, UpdateStaleness } from "../../../../utils/projects";

export interface DashboardProjectOption extends ProjectRef {
  status: ProjectStatus;
  health: ProjectHealth;
  archivedAt: string | null;
}

export interface DashboardProjectItem {
  project: Project;
  progress: ProjectProgress;
  pullRequests: {
    open: number;
    draft: number;
    total: number;
  };
  timeLast7DaysSeconds: number;
  latestUpdate: ProjectUpdate | null;
  staleness: UpdateStaleness;
}

export interface DashboardResponse {
  config: DashboardConfig;
  hasSavedConfig: boolean;
  totalWorkspaceProjects: number;
  items: DashboardProjectItem[];
  availableProjects: DashboardProjectOption[];
}

export default defineEventHandler(async (event): Promise<DashboardResponse> => {
  const { user, workspace } = await requireWorkspace(event, "member");

  const [savedRow, allProjectRows] = await Promise.all([
    db.query.dashboards.findFirst({
      where: and(
        eq(schema.dashboards.workspaceId, workspace.id),
        eq(schema.dashboards.userId, user.id),
      ),
    }),
    db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.workspaceId, workspace.id))
      .orderBy(
        sql`case when ${schema.projects.archivedAt} is null then 0 else 1 end`,
        asc(schema.projects.name),
      ),
  ]);

  const projectById = new Map(allProjectRows.map(row => [row.id, row]));
  const existingIds = new Set(projectById.keys());
  const hasSavedConfig = Boolean(savedRow);

  const config = savedRow
    ? sanitizeDashboardConfig(savedRow.config, existingIds)
    : buildDefaultDashboardConfig(allProjectRows);

  const trackedRows = config.projectIds
    .map(id => projectById.get(id))
    .filter((row): row is (typeof allProjectRows)[number] => Boolean(row));

  const trackedIds = trackedRows.map(row => row.id);
  const trackedIdSet = new Set(trackedIds);

  const availableProjects: DashboardProjectOption[] = allProjectRows
    .filter(row => !row.archivedAt || trackedIdSet.has(row.id))
    .map(row => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
      status: row.status,
      health: row.health,
      archivedAt: row.archivedAt ? toIsoTimestamp(row.archivedAt) : null,
    }));

  if (!trackedIds.length) {
    return {
      config,
      hasSavedConfig,
      totalWorkspaceProjects: allProjectRows.filter(row => !row.archivedAt).length,
      items: [],
      availableProjects,
    };
  }

  const now = new Date();
  const sevenDaysAgoDate = getUtcDateDaysAgo(6, now);
  const idChunks = chunk(trackedIds, D1_MAX_BOUND_PARAMETERS - 10);

  const [progressChunks, prChunks, timeChunks, updateChunks] = await Promise.all([
    Promise.all(idChunks.map(part =>
      db
        .select({
          projectId: schema.workItems.projectId,
          total: sql<number>`count(*)`,
          done: sql<number>`coalesce(sum(case when ${schema.workItems.status} = 'done' then 1 else 0 end), 0)`,
        })
        .from(schema.workItems)
        .where(and(
          eq(schema.workItems.workspaceId, workspace.id),
          inArray(schema.workItems.projectId, part),
          ne(schema.workItems.status, "declined"),
        ))
        .groupBy(schema.workItems.projectId),
    )),
    Promise.all(idChunks.map(part =>
      db
        .select({
          projectId: schema.pullRequests.projectId,
          open: sql<number>`coalesce(sum(case when ${schema.pullRequests.state} = 'open' then 1 else 0 end), 0)`,
          draft: sql<number>`coalesce(sum(case when ${schema.pullRequests.state} = 'draft' then 1 else 0 end), 0)`,
        })
        .from(schema.pullRequests)
        .where(and(
          eq(schema.pullRequests.workspaceId, workspace.id),
          inArray(schema.pullRequests.projectId, part),
          inArray(schema.pullRequests.state, ["open", "draft"]),
        ))
        .groupBy(schema.pullRequests.projectId),
    )),
    Promise.all(idChunks.map(part =>
      db
        .select({
          projectId: schema.timeEntries.projectId,
          seconds: sql<number>`coalesce(sum(${schema.timeEntries.durationSeconds}), 0)`,
        })
        .from(schema.timeEntries)
        .where(and(
          eq(schema.timeEntries.workspaceId, workspace.id),
          inArray(schema.timeEntries.projectId, part),
          isNotNull(schema.timeEntries.durationSeconds),
          gte(schema.timeEntries.entryDate, sevenDaysAgoDate),
        ))
        .groupBy(schema.timeEntries.projectId),
    )),
    Promise.all(idChunks.map((part) => {
      const ranked = db.$with("ranked_dashboard_updates").as(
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
    })),
  ]);

  const progressByProject = new Map(
    progressChunks.flat()
      .filter((row): row is typeof row & { projectId: string } => Boolean(row.projectId))
      .map(row => [row.projectId, computeProgress(Number(row.done), Number(row.total))]),
  );

  const prByProject = new Map(
    prChunks.flat()
      .filter((row): row is typeof row & { projectId: string } => Boolean(row.projectId))
      .map((row) => {
        const open = Number(row.open);
        const draft = Number(row.draft);
        return [row.projectId, { open, draft, total: open + draft }];
      }),
  );

  const timeByProject = new Map(
    timeChunks.flat().map(row => [row.projectId, Number(row.seconds)]),
  );

  const latestUpdateRows = updateChunks.flat();
  const latestUpdateByProject = new Map(
    latestUpdateRows.map(row => [row.projectId, row]),
  );

  const people = await loadPeople([
    ...trackedRows.map(row => row.leadUserId),
    ...latestUpdateRows.map(row => row.authorUserId),
  ]);

  const items: DashboardProjectItem[] = trackedRows.map((row) => {
    const project = mapProjectRow(row, people);
    const latestRow = latestUpdateByProject.get(row.id);
    const latestUpdate = latestRow ? mapProjectUpdateRow(latestRow, people) : null;
    const staleness = getUpdateStaleness(latestUpdate?.createdAt ?? null, {
      now,
      status: project.status,
    });

    return {
      project,
      progress: progressByProject.get(row.id) ?? computeProgress(0, 0),
      pullRequests: prByProject.get(row.id) ?? { open: 0, draft: 0, total: 0 },
      timeLast7DaysSeconds: timeByProject.get(row.id) ?? 0,
      latestUpdate,
      staleness,
    };
  });

  return {
    config,
    hasSavedConfig,
    totalWorkspaceProjects: allProjectRows.filter(row => !row.archivedAt).length,
    items,
    availableProjects,
  };
});
