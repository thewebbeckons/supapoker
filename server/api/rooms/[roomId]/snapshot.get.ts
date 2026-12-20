export default defineEventHandler(async (event) => {
  const user = await requireAppUser(event);
  const roomId = getRouterParam(event, "roomId");
  if (!roomId) throw createError({ statusCode: 400, message: "Room ID is required." });

  await requireRoomParticipant(roomId, user.id);
  const stub = getRoomSessionStub(event, roomId);

  try {
    let snapshot = await stub.getSnapshot(user.id);
    if (!snapshot.room) {
      await syncRoomSession(event, roomId);
      snapshot = await stub.getSnapshot(user.id);
    }
    return snapshot;
  } catch (error) {
    throw toRoomSessionHttpError(error);
  }
});
