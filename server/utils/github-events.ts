import { and, eq, gt, gte, lte, sql } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import { parseItemNumbers, type PullRequestState } from "#shared/utils/planning";
import type { WorkspaceRow } from "./workspace";
import { githubTransition, overallReview, checkPriority, suiteState } from "./github-rules";

const { pullRequests: prs, pullRequestChecks: checks, pullRequestReviews: reviews, pullRequestWorkItems: links, workItems, projects } = schema;
const repoSchema = z.object({ full_name: z.string().regex(/^[\w.-]+\/[\w.-]+$/).toLowerCase() });
const sha = z.string().regex(/^[a-f0-9]{40,64}$/i);
const user = z.object({ login: z.string().min(1).max(128) });
const date = z.iso.datetime().transform(s => new Date(s));
const count = z.int().nonnegative();
const pull = z.object({
  number: z.int().positive(), title: z.string().min(1), body: z.string().nullish(),
  html_url: z.url().startsWith("https://github.com/"), user,
  head: z.object({ sha, ref: z.string().min(1) }),
  state: z.enum(["open", "closed"]), draft: z.boolean().optional(),
  merged: z.boolean().optional(), merged_at: date.nullish(),
  created_at: date, updated_at: date, additions: count.optional(), deletions: count.optional(),
});
const review = z.object({
  user, submitted_at: date,
  state: z.string().toLowerCase().pipe(z.enum(["approved", "changes_requested", "commented", "dismissed"])),
});
const suite = z.object({
  id: z.int().positive(), updated_at: date, head_sha: sha,
  status: z.string().min(1), conclusion: z.string().nullable(), latest_check_runs_count: count.optional(),
});
// Evaluate inside the write so simultaneous deliveries cannot publish a stale aggregate.
function currentChecks(workspaceId: string, repo: string, head: string) {
  const priorities = checkPriority.map((state, rank) => sql`when ${state} then ${rank}`);
  return sql`coalesce((select state from pull_request_checks
    where workspace_id = ${workspaceId} and repo_full_name = ${repo} and head_sha = ${head}
    order by case state ${sql.join(priorities, sql.raw(" "))} end limit 1), 'none')`;
}

const envelope = z.object({ repository: repoSchema, pull_request: pull });
const invalid = () => createError({ statusCode: 400, message: "Invalid GitHub event." });

export async function processGithub(workspace: WorkspaceRow, kind: string, payload: unknown, deliveryId: string, resume: boolean) {
  const scope = eq(prs.workspaceId, workspace.id);
  if (kind === "check_suite") {
    const parsed = z.object({ repository: repoSchema, check_suite: suite }).safeParse(payload);
    if (!parsed.success) throw invalid();
    const { repository, check_suite: check } = parsed.data;
    const repo = repository.full_name;
    const values = {
      state: suiteState(check.status, check.conclusion, check.latest_check_runs_count),
      githubUpdatedAt: check.updated_at,
    };
    await db.batch([
      db.insert(checks).values({ workspaceId: workspace.id, repoFullName: repo,
        headSha: check.head_sha, suiteId: String(check.id), ...values })
        .onConflictDoUpdate({
          target: [checks.workspaceId, checks.repoFullName, checks.headSha, checks.suiteId],
          set: values, setWhere: lte(checks.githubUpdatedAt, check.updated_at),
        }),
      db.update(prs).set({ checksState: currentChecks(workspace.id, repo, check.head_sha), updatedAt: new Date() })
        .where(and(scope, eq(prs.repoFullName, repo), eq(prs.headSha, check.head_sha))),
    ]);
    return;
  }
  if (kind !== "pull_request" && kind !== "pull_request_review") return;
  const parsed = envelope.extend({ review: kind === "pull_request_review" ? review : z.undefined().optional() }).safeParse(payload);
  if (!parsed.success) throw invalid();
  const { repository, pull_request: pr, review: vote } = parsed.data;
  const repoFullName = repository.full_name;
  const match = and(scope, eq(prs.repoFullName, repoFullName), eq(prs.number, pr.number));
  const old = await db.query.pullRequests.findFirst({ where: match });
  const id = old?.id ?? crypto.randomUUID();
  // A review snapshot may omit size and merge details. Only seed from it if the PR is missing.
  if (!old || ((resume || !vote) && pr.updated_at >= old.githubUpdatedAt)) {
    const state: PullRequestState = pr.merged || pr.merged_at ? "merged"
      : pr.state === "closed" ? "closed" : pr.draft ? "draft" : "open";
    const project = await db.query.projects.findFirst({ where: and(eq(projects.workspaceId, workspace.id),
      eq(projects.repoFullName, repoFullName)), columns: { id: true } });
    const fields = {
      projectId: project?.id ?? null, title: pr.title, url: pr.html_url, authorLogin: pr.user.login,
      headBranch: pr.head.ref, headSha: pr.head.sha, state, additions: pr.additions ?? old?.additions ?? 0,
      deletions: pr.deletions ?? old?.deletions ?? 0, openedAt: pr.created_at, mergedAt: pr.merged_at ?? null,
      githubUpdatedAt: pr.updated_at, updatedAt: new Date(),
      checksState: currentChecks(workspace.id, repoFullName, pr.head.sha),
    };
    const numbers = parseItemNumbers(workspace.itemPrefix, [pr.head.ref, pr.title, pr.body].join("\n"));
    // Keep the snapshot and links atomic. json_each uses one binding even for a long list.
    const saved = old
      ? db.update(prs).set(fields).where(and(match, lte(prs.githubUpdatedAt, pr.updated_at))).returning()
      : db.insert(prs).values({ id, workspaceId: workspace.id, repoFullName, number: pr.number, ...fields }).returning();
    const current = sql`exists (select 1 from pull_requests where id = ${id} and github_updated_at = ${Math.floor(+pr.updated_at / 1000)})`;
    const transition = resume || old?.state !== state;
    const [rows] = await db.batch([
      saved,
      db.delete(links).where(and(eq(links.pullRequestId, id), current)),
      db.insert(links).select(db.select({ pullRequestId: sql<string>`${id}`.as("pull_request_id"), workItemId: workItems.id })
        .from(workItems).where(and(eq(workItems.workspaceId, workspace.id), current,
          sql`${workItems.number} in (select value from json_each(${JSON.stringify(numbers)}))`))),
      db.update(schema.githubDeliveries).set({ event: transition ? "processing:transition" : "processing:received" })
        .where(and(eq(schema.githubDeliveries.workspaceId, workspace.id), eq(schema.githubDeliveries.id, deliveryId), current)),
    ]);
    if (rows.length && transition) {
      const items = await db.select({ item: workItems }).from(workItems).innerJoin(links, eq(links.workItemId, workItems.id))
        .where(and(eq(workItems.workspaceId, workspace.id), eq(links.pullRequestId, id)));
      for (const { item } of items) {
        const linked = await db.select({ state: prs.state }).from(prs).innerJoin(links, eq(links.pullRequestId, prs.id))
          .where(and(scope, eq(links.workItemId, item.id)));
        const status = githubTransition(item.status, resume ? undefined : old?.state, state, linked.map(row => row.state));
        if (status) await updateWorkItem(workspace, item, { status }, null);
      }
    }
  }
  if (!vote) return;
  // Retain a dismissed timestamp as a tombstone against late approvals.
  const dismissed = vote.state === "dismissed";
  const values = { state: vote.state === "dismissed" ? "pending" as const : vote.state, submittedAt: vote.submitted_at };
  await db.insert(reviews).values({ pullRequestId: id, reviewerLogin: vote.user.login.toLowerCase(), ...values })
    .onConflictDoUpdate({ target: [reviews.pullRequestId, reviews.reviewerLogin], set: values,
      setWhere: (dismissed ? gte : gt)(sql`excluded.submitted_at`, reviews.submittedAt) });
  const votes = await db.select({ state: reviews.state }).from(reviews).where(eq(reviews.pullRequestId, id));
  await db.update(prs).set({ reviewState: overallReview(votes.map(v => v.state)), updatedAt: new Date() }).where(match);
}
