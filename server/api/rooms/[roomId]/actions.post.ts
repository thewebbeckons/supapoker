import { z } from "zod";

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("setActive"), storyId: z.string() }),
  z.object({ type: z.literal("startVote"), storyId: z.string() }),
  z.object({ type: z.literal("stopVote"), storyId: z.string() }),
  z.object({ type: z.literal("completeStory"), storyId: z.string(), estimate: z.number().finite().nonnegative().nullable().optional() }),
  z.object({ type: z.literal("poke") }),
]);

export default defineEventHandler(async (event) => {
  const user = await requireAppUser(event);
  const roomId = getRouterParam(event, "roomId");
  if (!roomId) throw createError({ statusCode: 400, message: "Room ID is required." });

  await requireRoomAdmin(roomId, user.id);
  const body = await readValidatedBody(event, actionSchema.parse);
  const stub = getRoomSessionStub(event, roomId);

  if (body.type === "poke") {
    await stub.poke(user.id).catch((error: unknown) => {
      throw toRoomSessionHttpError(error);
    });
    return { ok: true };
  }

  if (body.type === "setActive") {
    const result = await stub.setActive(body.storyId).catch((error: unknown) => {
      throw toRoomSessionHttpError(error);
    });
    scheduleRoomSummaryUpdate(event, roomId, { activeStoryTitle: result.activeStoryTitle });
    return { ok: true };
  }

  if (body.type === "startVote") {
    const result = await stub.startVote(body.storyId).catch((error: unknown) => {
      throw toRoomSessionHttpError(error);
    });
    scheduleRoomSummaryUpdate(event, roomId, { activeStoryTitle: result.activeStoryTitle });
    return { ok: true };
  }

  if (body.type === "stopVote") {
    const result = await stub.stopVote(body.storyId).catch((error: unknown) => {
      throw toRoomSessionHttpError(error);
    });
    scheduleRoomSummaryUpdate(event, roomId, { activeStoryTitle: result.activeStoryTitle });
    captureServerEvent(event, {
      distinctId: user.id,
      event: "server_vote_revealed",
      properties: {
        room_id: roomId,
        story_id: body.storyId,
        vote_count: result.voteCount,
        vote_average: result.average,
      },
    });
    return {
      votes: result.votes,
      average: result.average,
      voteCount: result.voteCount,
    };
  }

  const result = await stub.completeStory(body.storyId, user.id, body.estimate).catch((error: unknown) => {
    throw toRoomSessionHttpError(error);
  });
  scheduleRoomSummaryUpdate(event, roomId, { activeStoryTitle: result.activeStoryTitle });
  await syncLinkedStory(event, roomId, body.storyId);
  captureServerEvent(event, {
    distinctId: user.id,
    event: "server_story_completed",
    properties: {
      room_id: roomId,
      story_id: body.storyId,
      final_estimate: result.finalEstimate,
      vote_count: result.voteCount,
    },
  });
  return {
    votes: result.votes,
    average: result.average,
    voteCount: result.voteCount,
  };
});
