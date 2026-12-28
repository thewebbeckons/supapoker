import { and, eq, inArray, isNull } from "drizzle-orm";
import { db, schema } from "hub:db";
import { z } from "zod";
import { formatItemRef } from "#shared/utils/planning";

const input = z.object({
  itemIds: z.array(z.string().min(1)).min(1).max(50),
  destination: z.union([
    z.object({ roomId: z.string().min(1) }),
    z.object({ name: z.string(), cardDeckId: z.string(), cardValues: z.array(z.string()).optional() }),
  ]),
});

export default defineEventHandler(async event => {
  const { workspace, user } = await requireWorkspace(event, "member");
  const { itemIds, destination } = await readValidatedBody(event, input.parse);
  return withPlanningLock(event, workspace.id, async () => {
    const { workItems } = schema;
    const items = await db.select().from(workItems).where(and(
      eq(workItems.workspaceId, workspace.id), eq(workItems.status, "backlog"),
      isNull(workItems.pokerRoomId), isNull(workItems.estimate), inArray(workItems.id, itemIds),
    )).orderBy(workItems.sortOrder);
    if (items.length !== itemIds.length) {
      throw createError({ statusCode: 409, message: "Select unsent backlog items that still need an estimate." });
    }
    const room = "roomId" in destination
      ? await requireRoomAdmin(destination.roomId, user.id)
      : await event.$fetch("/api/rooms", { method: "POST", body: destination });
    const stub = getRoomSessionStub(event, room.id);
    // Allocate in the room, then persist links before broadcasting. Interrupted
    // batches have no orphan stories. Sync releases links to unpublished IDs.
    const ids = await stub.allocateStoryIds(items.length);
    for (const [index, item] of items.entries()) {
      await updateWorkItem(workspace, item, { pokerRoomId: room.id, pokerStoryId: ids[index]! }, user.id);
    }
    const titles = items.map(item =>
      `${formatItemRef(workspace.itemPrefix, item.number)} ${item.title}`.slice(0, 240).trim());
    const result = await stub.createStories(room.id, titles, ids);
    scheduleRoomSummaryUpdate(event, room.id, { activeStoryTitle: result.activeStoryTitle });
    return { roomId: room.id };
  });
});
