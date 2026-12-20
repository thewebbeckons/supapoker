export default defineEventHandler(async (event) => {
  const user = await requireAppUser(event);
  const roomId = getRouterParam(event, "roomId");
  if (!roomId) throw createError({ statusCode: 400, message: "Room ID is required." });

  await requireRoomParticipant(roomId, user.id);
  return getRoomSessionStub(event, roomId)
    .listStories()
    .catch((error: unknown) => {
      throw toRoomSessionHttpError(error);
    });
});
