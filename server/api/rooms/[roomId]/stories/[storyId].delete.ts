export default defineEventHandler(async (event) => {
  const user = await requireAppUser(event);
  const roomId = getRouterParam(event, "roomId");
  const storyId = getRouterParam(event, "storyId");
  if (!roomId || !storyId) throw createError({ statusCode: 400, message: "Room ID and story ID are required." });

  await requireRoomAdmin(roomId, user.id);
  const result = await getRoomSessionStub(event, roomId)
    .deleteStory(storyId)
    .catch((error: unknown) => {
      throw toRoomSessionHttpError(error);
    });

  scheduleRoomSummaryUpdate(event, roomId, { activeStoryTitle: result.activeStoryTitle });
  await syncLinkedStory(event, roomId, storyId);
  return { ok: true };
});
