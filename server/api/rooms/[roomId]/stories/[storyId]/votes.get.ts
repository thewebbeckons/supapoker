export default defineEventHandler(async (event) => {
  const user = await requireAppUser(event);
  const roomId = getRouterParam(event, "roomId");
  const storyId = getRouterParam(event, "storyId");
  if (!roomId || !storyId) throw createError({ statusCode: 400, message: "Room ID and story ID are required." });

  await requireRoomParticipant(roomId, user.id);
  return getRoomSessionStub(event, roomId)
    .getStoryVotes(storyId)
    .catch((error: unknown) => {
      throw toRoomSessionHttpError(error);
    });
});
