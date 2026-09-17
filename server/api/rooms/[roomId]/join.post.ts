import { db, schema } from "hub:db";
import { z } from "zod";

const joinRoomSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
});

export default defineEventHandler(async (event) => {
  const user = await requireAppUser(event);
  const roomId = getRouterParam(event, "roomId");
  if (!roomId) throw createError({ statusCode: 400, message: "Room ID is required." });

  await requireRoom(roomId);
  const body = await readValidatedBody(event, joinRoomSchema.parse);
  await enforceParticipantCapacity(roomId, user.id);
  const now = new Date();

  try {
    if (isAnonymousAppUser(user)) {
      const name = await resolveGuestDisplayName(user.id, body.name);
      if (!name) throw createError({ statusCode: 400, message: "Display name is required." });

      await db.batch([
        db.insert(schema.profiles).values({
          userId: user.id,
          name,
          lastActiveAt: now,
          createdAt: now,
          updatedAt: now,
        }).onConflictDoUpdate({
          target: schema.profiles.userId,
          set: { name, lastActiveAt: now, updatedAt: now },
        }),
        db.insert(schema.roomParticipants).values({ roomId, userId: user.id, joinedAt: now }).onConflictDoNothing(),
      ]);
    } else {
      await db.insert(schema.roomParticipants)
        .values({ roomId, userId: user.id, joinedAt: now })
        .onConflictDoNothing();
    }
  } catch (error) {
    rethrowDatabaseRoomLimit(error);
  }

  await syncRoomSession(event, roomId);

  const posthog = useServerPostHog();
  const sessionId = getHeader(event, "x-posthog-session-id");
  const distinctId = getHeader(event, "x-posthog-distinct-id") || user.id;
  posthog.capture({
    distinctId,
    event: "server_room_joined",
    properties: { $session_id: sessionId, room_id: roomId, is_guest: isAnonymousAppUser(user) },
  });
  await posthog.flush();

  return { ok: true };
});
