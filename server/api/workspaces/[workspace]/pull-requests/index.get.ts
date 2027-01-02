import { and, desc, eq, gte, inArray, or } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import type { PullRequest } from "#shared/types/planning";
import { formatItemRef, slugify } from "#shared/utils/planning";

const { pullRequests: prs, projects, pullRequestWorkItems: links, workItems } = schema;
export default defineEventHandler(async event => {
  const { workspace } = await requireWorkspace(event, "member");
  const { workItemId } = await getValidatedQuery(event, z.object({ workItemId: z.string().min(1).optional() }).parse);
  const scope = eq(workItems.workspaceId, workspace.id);
  const item = workItemId ? await db.query.workItems.findFirst({
    where: and(scope, eq(workItems.id, workItemId)), columns: { number: true, title: true },
  }) : null;
  if (workItemId && !item) throw createError({ statusCode: 404 });
  const recent = new Date(Date.now() - 14 * 86400000);
  const rows = await db.select({ pr: prs, project: { id: projects.id, name: projects.name, kind: projects.kind } })
    .from(prs).leftJoin(projects, and(eq(prs.projectId, projects.id), eq(projects.workspaceId, workspace.id)))
    .where(and(eq(prs.workspaceId, workspace.id), workItemId
      ? inArray(prs.id, db.select({ id: links.pullRequestId }).from(links).where(eq(links.workItemId, workItemId)))
      : or(inArray(prs.state, ["open", "draft"]), and(eq(prs.state, "merged"), gte(prs.mergedAt, recent)))))
    .orderBy(desc(prs.updatedAt));
  const byPr = new Map<string, PullRequest["workItems"]>();
  for (const ids of chunk(rows.map(r => r.pr.id), D1_MAX_BOUND_PARAMETERS - 10)) {
    const refs = await db.select({ key: links.pullRequestId, id: workItems.id, number: workItems.number,
      title: workItems.title, status: workItems.status }).from(links).innerJoin(workItems, eq(workItems.id, links.workItemId))
      .where(and(scope, inArray(links.pullRequestId, ids)));
    for (const { key, number, ...rest } of refs) {
      const list = byPr.get(key) ?? [];
      list.push({ ...rest, ref: formatItemRef(workspace.itemPrefix, number) });
      byPr.set(key, list);
    }
  }
  const requests: PullRequest[] = rows.map(({ pr, project }) => ({
    id: pr.id, repoFullName: pr.repoFullName, number: pr.number, title: pr.title, url: pr.url,
    authorLogin: pr.authorLogin, authorAvatarUrl: pr.authorAvatarUrl, headBranch: pr.headBranch,
    state: pr.state, reviewState: pr.reviewState, checksState: pr.checksState, additions: pr.additions,
    deletions: pr.deletions, project, workItems: byPr.get(pr.id) ?? [], openedAt: pr.openedAt.toISOString(),
    mergedAt: pr.mergedAt?.toISOString() ?? null, updatedAt: pr.updatedAt.toISOString(),
  }));
  return { requests, configured: Boolean(workspace.githubWebhookSecret),
    branch: item ? slugify(formatItemRef(workspace.itemPrefix, item.number) + "-" + item.title) : null };
});
