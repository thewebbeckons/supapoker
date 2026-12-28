import { and, eq, gt, isNull, lt, notExists, or } from "drizzle-orm";
import { useLogger } from "evlog";
import type { H3Event } from "h3";
import { db, schema } from "hub:db";

const STALE_GUEST_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const CLEANUP_BATCH_SIZE = 100;

/**
 * Guests can no longer be created. This keeps the promise in the privacy policy
 * by deleting the remaining ones after 30 days; once none are left, this file,
 * its maintenance route, and the cron trigger can all go.
 */
export async function cleanupStaleGuests(event: H3Event) {
  const log = useLogger(event);
  const now = new Date();
  const staleBefore = new Date(now.getTime() - STALE_GUEST_AGE_MS);
  const hasActiveSession = db
    .select({ id: schema.session.id })
    .from(schema.session)
    .where(and(
      eq(schema.session.userId, schema.user.id),
      gt(schema.session.expiresAt, now),
    ));

  const candidates = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .leftJoin(schema.profiles, eq(schema.profiles.userId, schema.user.id))
    .where(and(
      eq(schema.user.isAnonymous, true),
      notExists(hasActiveSession),
      or(
        lt(schema.profiles.lastActiveAt, staleBefore),
        and(isNull(schema.profiles.lastActiveAt), lt(schema.user.createdAt, staleBefore)),
      ),
    ))
    .limit(CLEANUP_BATCH_SIZE);

  let deletedUsers = 0;
  let deletedRooms = 0;
  let failedUsers = 0;

  for (const candidate of candidates) {
    const [ownedRoom, participantRows] = await Promise.all([
      db.query.guestRoomOwnerships.findFirst({
        where: eq(schema.guestRoomOwnerships.userId, candidate.id),
      }),
      db.select({ roomId: schema.roomParticipants.roomId })
        .from(schema.roomParticipants)
        .where(eq(schema.roomParticipants.userId, candidate.id)),
    ]);

    const ownedStub = ownedRoom ? getRoomSessionStub(event, ownedRoom.roomId) : null;
    const survivingRoomIds = new Set(
      participantRows
        .map(row => row.roomId)
        .filter(roomId => roomId !== ownedRoom?.roomId),
    );

    try {
      if (ownedStub) await ownedStub.beginDelete();
      // Drop the guest's open ballots first so no later reveal tries to
      // snapshot a vote for a user that no longer exists.
      await Promise.all([...survivingRoomIds].map(roomId =>
        getRoomSessionStub(event, roomId).removeUserVotes(candidate.id)));
      await db.delete(schema.user).where(eq(schema.user.id, candidate.id));
    } catch (error) {
      failedUsers += 1;
      if (ownedStub) await ownedStub.cancelDelete().catch(() => {});
      log.error(
        error instanceof Error ? error : String(error),
        {
          operation: "guest.cleanup.delete",
          userId: candidate.id,
        },
      );
      continue;
    }

    deletedUsers += 1;
    if (ownedStub) {
      deletedRooms += 1;
      try {
        await ownedStub.finalizeDelete();
      } catch (error) {
        log.error(
          error instanceof Error ? error : String(error),
          {
            operation: "guest.cleanup.realtime-finalize",
            userId: candidate.id,
            roomId: ownedRoom?.roomId,
          },
        );
      }
    }

    const syncResults = await Promise.allSettled(
      [...survivingRoomIds].map(roomId => syncRoomSession(event, roomId)),
    );
    for (const result of syncResults) {
      if (result.status === "rejected") {
        log.error(
          result.reason instanceof Error ? result.reason : String(result.reason),
          { operation: "guest.cleanup.realtime-sync", userId: candidate.id },
        );
      }
    }
  }

  return {
    processed: candidates.length,
    deletedUsers,
    deletedRooms,
    failedUsers,
    hasMore: candidates.length === CLEANUP_BATCH_SIZE,
  };
}
