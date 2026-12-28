import { and, asc, desc, eq, inArray, isNotNull, ne, notInArray, sql } from "drizzle-orm";
import { db, schema } from "#server/db";
import type { Project, ProjectUpdate, PullRequest, WorkItem } from "#shared/types/planning";
import { formatItemRef } from "#shared/utils/planning";
import type { ProjectProgress, UpdateStaleness } from "../../../../../utils/projects";

export interface ProjectDetail extends Project {
  updates: ProjectUpdate[];
  openWorkItems: WorkItem[];
  openPullRequests: PullRequest[];
  progress: ProjectProgress;
  staleness: UpdateStaleness;
  timeTotalSeconds: number;
  timeLast7DaysSeconds: number;
}

export default defineEventHandler(async (event): Promise<ProjectDetail> => {
  const { workspace } = await requireWorkspace(event, "member");
  const projectId = getRouterParam(event, "projectId") ?? "";
  const projectRow = await requireProject(workspace.id, projectId);

  const now = new Date();
  const sevenDaysAgoDate = getUtcDateDaysAgo(6, now);

  const [updateRows, openWorkItemRows, progressRows, openPrRows, timeRows] = await Promise.all([
    db
      .select()
      .from(schema.projectUpdates)
      .where(eq(schema.projectUpdates.projectId, projectRow.id))
      .orderBy(desc(schema.projectUpdates.createdAt), desc(schema.projectUpdates.id))
      .limit(100),
    db
      .select()
      .from(schema.workItems)
      .where(and(
        eq(schema.workItems.workspaceId, workspace.id),
        eq(schema.workItems.projectId, projectRow.id),
        notInArray(schema.workItems.status, ["done", "declined"]),
      ))
      .orderBy(asc(schema.workItems.sortOrder), asc(schema.workItems.number))
      .limit(200),
    db
      .select({
        total: sql<number>`count(*)`,
        done: sql<number>`coalesce(sum(case when ${schema.workItems.status} = 'done' then 1 else 0 end), 0)`,
      })
      .from(schema.workItems)
      .where(and(
        eq(schema.workItems.workspaceId, workspace.id),
        eq(schema.workItems.projectId, projectRow.id),
        ne(schema.workItems.status, "declined"),
      )),
    db
      .select()
      .from(schema.pullRequests)
      .where(and(
        eq(schema.pullRequests.workspaceId, workspace.id),
        eq(schema.pullRequests.projectId, projectRow.id),
        inArray(schema.pullRequests.state, ["open", "draft"]),
      ))
      .orderBy(desc(schema.pullRequests.openedAt))
      .limit(50),
    db
      .select({
        totalSeconds: sql<number>`coalesce(sum(${schema.timeEntries.durationSeconds}), 0)`,
        last7DaysSeconds: sql<number>`coalesce(sum(case when ${schema.timeEntries.entryDate} >= ${sevenDaysAgoDate} then ${schema.timeEntries.durationSeconds} else 0 end), 0)`,
      })
      .from(schema.timeEntries)
      .where(and(
        eq(schema.timeEntries.workspaceId, workspace.id),
        eq(schema.timeEntries.projectId, projectRow.id),
        isNotNull(schema.timeEntries.durationSeconds),
      )),
  ]);

  const prIds = openPrRows.map(pr => pr.id);
  const [people, openWorkItems, linkedPrItemChunks] = await Promise.all([
    loadPeople([
      projectRow.leadUserId,
      ...updateRows.map(update => update.authorUserId),
    ]),
    openWorkItemRows.length ? mapWorkItems(workspace, openWorkItemRows) : Promise.resolve([]),
    prIds.length
      ? Promise.all(
          chunk(prIds, D1_MAX_BOUND_PARAMETERS - 10).map(part =>
            db
              .select({
                pullRequestId: schema.pullRequestWorkItems.pullRequestId,
                id: schema.workItems.id,
                number: schema.workItems.number,
                title: schema.workItems.title,
                status: schema.workItems.status,
              })
              .from(schema.pullRequestWorkItems)
              .innerJoin(schema.workItems, and(
                eq(schema.workItems.id, schema.pullRequestWorkItems.workItemId),
                eq(schema.workItems.workspaceId, workspace.id),
              ))
              .where(inArray(schema.pullRequestWorkItems.pullRequestId, part)),
          ),
        )
      : Promise.resolve([]),
  ]);

  const linkedByPrId = new Map<string, PullRequest["workItems"]>();
  for (const row of linkedPrItemChunks.flat()) {
    const list = linkedByPrId.get(row.pullRequestId) ?? [];
    list.push({
      id: row.id,
      ref: formatItemRef(workspace.itemPrefix, row.number),
      title: row.title,
      status: row.status,
    });
    linkedByPrId.set(row.pullRequestId, list);
  }

  const project = mapProjectRow(projectRow, people);
  const projectRef = { id: project.id, name: project.name, kind: project.kind };
  const updates = updateRows.map(row => mapProjectUpdateRow(row, people));

  const openPullRequests: PullRequest[] = openPrRows.map(row => ({
    id: row.id,
    repoFullName: row.repoFullName,
    number: row.number,
    title: row.title,
    url: row.url,
    authorLogin: row.authorLogin,
    authorAvatarUrl: row.authorAvatarUrl,
    headBranch: row.headBranch,
    state: row.state,
    reviewState: row.reviewState,
    checksState: row.checksState,
    additions: row.additions,
    deletions: row.deletions,
    project: projectRef,
    workItems: linkedByPrId.get(row.id) ?? [],
    openedAt: toIsoTimestamp(row.openedAt),
    mergedAt: row.mergedAt ? toIsoTimestamp(row.mergedAt) : null,
    updatedAt: toIsoTimestamp(row.updatedAt),
  }));

  const progress = computeProgress(
    Number(progressRows[0]?.done ?? 0),
    Number(progressRows[0]?.total ?? 0),
  );
  const staleness = getUpdateStaleness(updates[0]?.createdAt ?? null, {
    now,
    status: project.status,
  });

  return {
    ...project,
    updates,
    openWorkItems,
    openPullRequests,
    progress,
    staleness,
    timeTotalSeconds: Number(timeRows[0]?.totalSeconds ?? 0),
    timeLast7DaysSeconds: Number(timeRows[0]?.last7DaysSeconds ?? 0),
  };
});
