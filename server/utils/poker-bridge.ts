import { and, eq } from "drizzle-orm";
import type { H3Event } from "h3";
import { db, schema } from "hub:db";
import type { WorkspaceRow } from "./workspace";

export async function withPlanningLock<T>(event: H3Event, workspaceId: string, run: () => Promise<T>) {
  const lock = getRoomSessionStub(event, `planning:${workspaceId}`);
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

export async function reconcileStory(event: H3Event, workspace: WorkspaceRow, roomId: string, storyId: string) {
  const item = await db.query.workItems.findFirst({
    where: and(eq(schema.workItems.workspaceId, workspace.id), eq(schema.workItems.pokerRoomId, roomId),
      eq(schema.workItems.pokerStoryId, storyId)),
  });
  if (!item) return;
  const result = await getRoomSessionStub(event, roomId).planningResult(storyId);
  if (result && result.status !== "completed") return;
  if (!result || result.estimate === null) {
    await updateWorkItem(workspace, item, { pokerRoomId: null, pokerStoryId: null }, result?.actor ?? null);
  } else if (item.estimate === null && result.actor) {
    await updateWorkItem(workspace, item, { estimate: result.estimate }, result.actor);
  }
}

export async function syncLinkedStory(event: H3Event, roomId: string, storyId: string) {
  try {
    const [row] = await db.select({ workspace: schema.workspaces }).from(schema.workItems)
      .innerJoin(schema.workspaces, eq(schema.workItems.workspaceId, schema.workspaces.id))
      .where(and(eq(schema.workItems.pokerRoomId, roomId), eq(schema.workItems.pokerStoryId, storyId)));
    if (row) await withPlanningLock(event, row.workspace.id, () => reconcileStory(event, row.workspace, roomId, storyId));
  } catch (error) {
    console.error("Planning sync failed", roomId, storyId, error);
  }
}
