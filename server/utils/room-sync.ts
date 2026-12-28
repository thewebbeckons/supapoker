import type { H3Event } from "h3";
import { eq } from "drizzle-orm";
import { db, schema } from "hub:db";
import type { RoomMetadataState } from "~/types/room";

export async function pokerMetadata(workspaceId: string): Promise<RoomMetadataState> {
  const [row] = await db.select({ name: schema.workspaces.name, table: schema.pokerTables })
    .from(schema.workspaces).innerJoin(schema.pokerTables, eq(schema.workspaces.id, schema.pokerTables.workspaceId))
    .where(eq(schema.workspaces.id, workspaceId));
  if (!row) return { room: null, players: [] };
  const ids = (await listWorkspaceAccess(workspaceId)).filter(m => m.role !== "requester").map(m => m.userId);
  const people = await loadPeople(ids);
  return {
    room: {
      id: workspaceId, name: row.name, cardDeckId: row.table.cardDeckId, cardValues: row.table.cardValues,
      activeStoryTitle: null,
    },
    players: [...people.values()].map(p => ({ ...p, avatar: p.avatar ?? "", isOnline: false })),
  };
}

export async function syncRoomSession(event: H3Event, workspaceId: string) {
  const stub = getRoomSessionStub(event, workspaceId);
  const sequence = await stub.beginMetadataSync();
  const metadata = await pokerMetadata(workspaceId);
  // Legacy sessions reached only by nightly cleanup have no workspace players.
  await stub.commitMetadataSync(sequence, metadata);
  return metadata;
}

export async function syncUserRoomSessions(event: H3Event, userId: string) {
  const workspaces = await listWorkspacesFor(userId);
  await Promise.allSettled(workspaces.filter(w => w.role !== "requester").map(w => syncRoomSession(event, w.id)));
}
