import type { H3Event } from "h3";
import { eq } from "drizzle-orm";
import { useLogger } from "evlog";
import { db, schema } from "hub:db";

export async function syncRoomSession(event: H3Event, roomId: string) {
  const stub = getRoomSessionStub(event, roomId);
  const sequence = await stub.beginMetadataSync();
  const metadata = await getRoomMetadataSnapshot(roomId);
  await stub.commitMetadataSync(sequence, metadata);
  return metadata;
}

export async function syncUserRoomSessions(event: H3Event, userId: string) {
  const [participantRows, adminRows] = await Promise.all([
    db
      .select({ roomId: schema.roomParticipants.roomId })
      .from(schema.roomParticipants)
      .where(eq(schema.roomParticipants.userId, userId)),
    db
      .select({ roomId: schema.rooms.id })
      .from(schema.rooms)
      .where(eq(schema.rooms.adminUserId, userId)),
  ]);

  const roomIds = new Set([
    ...participantRows.map(row => row.roomId),
    ...adminRows.map(row => row.roomId),
  ]);

  await Promise.all([...roomIds].map(roomId => syncRoomSession(event, roomId)));
}

/**
 * Mirrors minimal room summary fields (`activeStoryTitle` and `updatedAt`) to
 * D1 off the critical path so `/rooms` stays fresh without ever blocking or
 * failing realtime room mutations.
 */
export function scheduleRoomSummaryUpdate(
  event: H3Event,
  roomId: string,
  summary: { activeStoryTitle?: string | null } = {},
) {
  const log = useLogger(event);
  const update = db
    .update(schema.rooms)
    .set({
      ...(summary.activeStoryTitle !== undefined ? { activeStoryTitle: summary.activeStoryTitle } : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.rooms.id, roomId))
    .catch((error: unknown) => {
      log.error(
        error instanceof Error ? error : String(error),
        { operation: "room.summary.d1-sync", roomId },
      );
    });

  event.waitUntil(update);
}
