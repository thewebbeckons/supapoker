import type { H3Event } from "h3";
import { eq } from "drizzle-orm";
import { db, schema } from "#server/db";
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
  await stub.commitMetadataSync(sequence, metadata);
  return metadata;
}

/** Pushes current names and access to each table, and disconnects anyone who lost it. */
export async function syncRoomSessions(event: H3Event, workspaceIds: Iterable<string>) {
  const results = await Promise.allSettled([...workspaceIds].map(id => syncRoomSession(event, id)));
  for (const result of results) {
    if (result.status === "rejected") console.error("Couldn't sync a poker table", result.reason);
  }
}

export async function syncUserRoomSessions(event: H3Event, user: Parameters<typeof listWorkspacesFor>[0]) {
  const workspaces = await listWorkspacesFor(user);
  await syncRoomSessions(event, workspaces.filter(w => w.role !== "requester").map(w => w.id));
}
