import { and, eq, inArray, isNull } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import { CARD_DECK_IDS, cardValuesValidationError, getCardDeckPreset } from "~/utils/card-decks";
import { formatItemRef } from "#shared/utils/planning";

const input = z.discriminatedUnion("type", [
  z.object({ type: z.literal("add"), itemIds: z.array(z.string()).min(1).max(50) }),
  z.object({ type: z.literal("deck"), deck: z.enum(CARD_DECK_IDS), cards: z.array(z.string().trim().min(1)).max(20) }),
  z.object({ type: z.enum(["sync", "poke"]) }),
  z.object({ type: z.literal("vote"), storyId: z.string(), value: z.string().max(12) }),
  z.object({ type: z.enum(["setActive", "startVote", "stopVote", "remove"]), storyId: z.string() }),
  z.object({ type: z.literal("complete"), storyId: z.string(), estimate: z.number().finite().nonnegative().nullable() }),
]);

export default defineEventHandler(async event => {
  const { workspace, user, role } = await requireWorkspace(event);
  const body = await readValidatedBody(event, input.parse);
  const stub = getRoomSessionStub(event, workspace.id);
  await syncRoomSession(event, workspace.id);
  if (body.type === "vote") {
    await stub.submitVote(body.storyId, user.id, body.value).catch(error => { throw toRoomSessionHttpError(error); });
    return { ok: true };
  }
  if (body.type === "poke") {
    await stub.poke(user.id);
    return { ok: true };
  }
  return withPlanningLock(event, workspace.id, async () => {
    await reconcileTable(event, workspace);
    const stories = await stub.listStories();
    const voting = stories.some(s => s.status === "voting");
    if (body.type === "deck") {
      if (role !== "admin") throw createError({ statusCode: 403 });
      if (voting) throw createError({ statusCode: 409, message: "Reveal the votes before changing decks." });
      const cards = [...(getCardDeckPreset(body.deck)?.values ?? body.cards)];
      const error = cardValuesValidationError(cards);
      if (error) throw createError({ statusCode: 400, message: error });
      await db.update(schema.pokerTables).set({ cardDeckId: body.deck, cardValues: cards, updatedAt: new Date() })
        .where(eq(schema.pokerTables.workspaceId, workspace.id));
      await syncRoomSession(event, workspace.id);
    } else if (body.type === "add") {
      const w = schema.workItems;
      const items = await db.select().from(w).where(and(eq(w.workspaceId, workspace.id), eq(w.status, "backlog"),
        isNull(w.pokerStoryId), isNull(w.estimate), inArray(w.id, body.itemIds))).orderBy(w.sortOrder);
      if (items.length !== body.itemIds.length) throw createError({ statusCode: 409, message: "Refresh the backlog and select available items." });
      const ids = await stub.allocateStoryIds(items.length);
      for (const [index, item] of items.entries()) {
        await updateWorkItem(workspace, item, { pokerStoryId: ids[index]! }, user.id);
      }
      await stub.createStories(workspace.id, items.map(item =>
        `${formatItemRef(workspace.itemPrefix, item.number)} ${item.title}`.slice(0, 240).trim()), ids);
    } else if (body.type === "complete") {
      await stub.completeStory(body.storyId, user.id, body.estimate);
      try {
        await reconcileTable(event, workspace);
      } catch (error) {
        console.error("Estimate sync failed", workspace.id, body.storyId, error);
        return { ok: false };
      }
    } else if (body.type === "remove") {
      await stub.deleteStory(body.storyId);
      await reconcileTable(event, workspace);
    } else if (body.type === "setActive") {
      if (voting) throw createError({ statusCode: 409, message: "Reveal votes first." });
      await stub.setActive(body.storyId);
    } else if (body.type === "startVote") {
      await stub.startVote(body.storyId);
    } else if (body.type === "stopVote") {
      await stub.stopVote(body.storyId);
    }
    return { ok: true };
  }).catch(error => { throw toRoomSessionHttpError(error); });
});
