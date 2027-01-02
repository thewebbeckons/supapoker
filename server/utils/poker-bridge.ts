import { and, eq, isNotNull } from "drizzle-orm";
import type { H3Event } from "h3";
import { db, schema } from "#server/db";
import type { WorkspaceRow } from "./workspace";

export async function withPlanningLock<T>(event: H3Event, workspaceId: string, run: () => Promise<T>) {
  const lock = getRoomSessionStub(event, workspaceId);
  const token = crypto.randomUUID();
  if (!await lock.claimPlanning(token)) {
    throw createError({ statusCode: 409, message: "Planning is being updated. Try again shortly." });
  }
  try {
    return await run();
  } finally {
    await lock.releasePlanning(token);
  }
}

export async function clearPokerTable(event: H3Event, workspaceId: string) {
  const stub = getRoomSessionStub(event, workspaceId);
  await stub.beginDelete();
  await stub.finalizeDelete();
}

// Run under the table lease. A link without a story is an interrupted
// enqueue/removal. A completed story is retained until D1 acknowledges it.
export async function reconcileTable(event: H3Event, workspace: WorkspaceRow) {
  const stub = getRoomSessionStub(event, workspace.id);
  const items = await db.select().from(schema.workItems).where(and(
    eq(schema.workItems.workspaceId, workspace.id), isNotNull(schema.workItems.pokerStoryId),
  ));
  const stories = new Map((await stub.listStories()).map(s => [s.id, s]));
  for (const item of items) {
    const id = item.pokerStoryId!;
    const story = stories.get(id);
    stories.delete(id);
    if (story && story.status !== "completed" && item.status === "backlog" && item.estimate === null) continue;
    const result = story?.status === "completed" ? await stub.planningResult(id) : null;
    await updateWorkItem(workspace, item, {
      pokerStoryId: null,
      ...(result && item.estimate === null && item.status === "backlog" ? { estimate: result.estimate } : {}),
    }, result?.actor ?? null);
    if (story) await stub.deleteStory(id);
  }
  for (const id of stories.keys()) await stub.deleteStory(id);
}
