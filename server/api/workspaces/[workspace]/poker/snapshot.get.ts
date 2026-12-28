export default defineEventHandler(async event => {
  const { workspace, user } = await requireWorkspace(event);
  await syncRoomSession(event, workspace.id);
  return getRoomSessionStub(event, workspace.id).getSnapshot(user.id);
});
