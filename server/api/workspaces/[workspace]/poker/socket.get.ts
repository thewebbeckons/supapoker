export default defineEventHandler(async event => {
  const { workspace, user } = await requireWorkspace(event);
  const syncSequence = await getRoomSessionStub(event, workspace.id).beginMetadataSync();
  const metadata = await pokerMetadata(workspace.id);
  const player = metadata.players.find(p => p.id === user.id);
  if (!player) throw createError({ statusCode: 403 });
  return { syncSequence, metadata, user: player };
});
