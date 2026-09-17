import type { H3Event } from "h3";
import { eq } from "drizzle-orm";
import { db, schema } from "hub:db";
import { MAX_PROFILE_SYNC_ROOMS, ROOM_SYNC_CONCURRENCY } from "~/utils/resource-limits";

export async function syncRoomSession(event: H3Event, roomId: string) {
  const stub = getRoomSessionStub(event, roomId);
  const sequence = await stub.beginStateSync();
  const snapshot = await getRoomRealtimeSnapshot(roomId);
  await stub.commitStateSync(sequence, snapshot);
  return snapshot;
}

export async function syncUserRoomSessions(event: H3Event, userId: string) {
  const [participantRows, adminRows] = await Promise.all([
    db
      .select({ roomId: schema.roomParticipants.roomId })
      .from(schema.roomParticipants)
      .where(eq(schema.roomParticipants.userId, userId))
      .limit(MAX_PROFILE_SYNC_ROOMS),
    db
      .select({ roomId: schema.rooms.id })
      .from(schema.rooms)
      .where(eq(schema.rooms.adminUserId, userId))
      .limit(MAX_PROFILE_SYNC_ROOMS),
  ]);

  const roomIds = new Set([
    ...adminRows.map(row => row.roomId),
    ...participantRows.map(row => row.roomId),
  ]);

  const boundedRoomIds = [...roomIds].slice(0, MAX_PROFILE_SYNC_ROOMS);
  let cursor = 0;

  async function syncNextRoom() {
    while (cursor < boundedRoomIds.length) {
      const roomId = boundedRoomIds[cursor];
      cursor += 1;
      if (roomId) await syncRoomSession(event, roomId);
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(ROOM_SYNC_CONCURRENCY, boundedRoomIds.length) },
      () => syncNextRoom(),
    ),
  );
}
