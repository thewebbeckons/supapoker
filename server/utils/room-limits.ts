import type { H3Event } from "h3";
import { count, eq, lt, lte, or, sql } from "drizzle-orm";
import { db, schema } from "hub:db";
import {
  MAX_OWNED_ROOMS_PER_USER,
  MAX_PARTICIPANTS_PER_ROOM,
  MAX_STORIES_PER_ROOM,
  ROOM_CREATION_RATE_LIMIT,
  ROOM_CREATION_RATE_WINDOW_MS,
} from "~/utils/resource-limits";

const DATABASE_LIMIT_ERRORS = {
  ROOM_OWNER_LIMIT: {
    statusCode: 409,
    message: `You can own up to ${MAX_OWNED_ROOMS_PER_USER} rooms. Delete a room before creating another.`,
    code: "ROOM_LIMIT",
    limit: MAX_OWNED_ROOMS_PER_USER,
  },
  ROOM_STORY_LIMIT: {
    statusCode: 409,
    message: `A room can contain up to ${MAX_STORIES_PER_ROOM} stories.`,
    code: "ROOM_STORY_LIMIT",
    limit: MAX_STORIES_PER_ROOM,
  },
  ROOM_PARTICIPANT_LIMIT: {
    statusCode: 409,
    message: `This room has reached its limit of ${MAX_PARTICIPANTS_PER_ROOM} participants.`,
    code: "ROOM_PARTICIPANT_LIMIT",
    limit: MAX_PARTICIPANTS_PER_ROOM,
  },
} as const;

type DatabaseLimitError = keyof typeof DATABASE_LIMIT_ERRORS;

function resourceLimitError(type: DatabaseLimitError) {
  const limit = DATABASE_LIMIT_ERRORS[type];
  return createError({
    statusCode: limit.statusCode,
    message: limit.message,
    data: { code: limit.code, limit: limit.limit },
  });
}

function errorChainText(error: unknown) {
  const messages: string[] = [];
  let current: unknown = error;

  for (let depth = 0; depth < 5 && current; depth += 1) {
    messages.push(current instanceof Error ? current.message : String(current));
    current = typeof current === "object" && current !== null && "cause" in current
      ? current.cause
      : null;
  }

  return messages.join(" ");
}

export function rethrowDatabaseRoomLimit(error: unknown): never {
  const message = errorChainText(error);
  const type = (Object.keys(DATABASE_LIMIT_ERRORS) as DatabaseLimitError[])
    .find(candidate => message.includes(candidate));

  if (type) throw resourceLimitError(type);
  throw error;
}

export async function enforceRoomCreationLimits(event: H3Event, userId: string) {
  const [ownedRoomCount] = await db
    .select({ value: count() })
    .from(schema.rooms)
    .where(eq(schema.rooms.adminUserId, userId));

  if ((ownedRoomCount?.value ?? 0) >= MAX_OWNED_ROOMS_PER_USER) {
    throw resourceLimitError("ROOM_OWNER_LIMIT");
  }

  const now = new Date();
  const resetBefore = new Date(now.getTime() - ROOM_CREATION_RATE_WINDOW_MS);
  const resetBeforeUnix = Math.floor(resetBefore.getTime() / 1000);
  const windowExpired = sql`${schema.roomCreationRateLimits.windowStartedAt} <= ${resetBeforeUnix}`;
  const accepted = await db
    .insert(schema.roomCreationRateLimits)
    .values({ userId, windowStartedAt: now, count: 1 })
    .onConflictDoUpdate({
      target: schema.roomCreationRateLimits.userId,
      set: {
        count: sql`CASE
          WHEN ${windowExpired} THEN 1
          ELSE ${schema.roomCreationRateLimits.count} + 1
        END`,
        windowStartedAt: sql`CASE
          WHEN ${windowExpired} THEN excluded.window_started_at
          ELSE ${schema.roomCreationRateLimits.windowStartedAt}
        END`,
      },
      setWhere: or(
        lte(schema.roomCreationRateLimits.windowStartedAt, resetBefore),
        lt(schema.roomCreationRateLimits.count, ROOM_CREATION_RATE_LIMIT),
      ),
    })
    .returning({ windowStartedAt: schema.roomCreationRateLimits.windowStartedAt });

  if (accepted.length > 0) return;

  const existing = await db.query.roomCreationRateLimits.findFirst({
    where: eq(schema.roomCreationRateLimits.userId, userId),
  });
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil(((existing?.windowStartedAt.getTime() ?? now.getTime())
      + ROOM_CREATION_RATE_WINDOW_MS - now.getTime()) / 1000),
  );
  setResponseHeader(event, "Retry-After", retryAfterSeconds);
  throw createError({
    statusCode: 429,
    message: `You can create up to ${ROOM_CREATION_RATE_LIMIT} rooms per hour. Try again later.`,
    data: {
      code: "ROOM_CREATION_RATE_LIMIT",
      limit: ROOM_CREATION_RATE_LIMIT,
      retryAfterSeconds,
    },
  });
}

export async function enforceStoryCapacity(roomId: string, requestedStories: number) {
  const [storyCount] = await db
    .select({ value: count() })
    .from(schema.stories)
    .where(eq(schema.stories.roomId, roomId));

  if ((storyCount?.value ?? 0) + requestedStories > MAX_STORIES_PER_ROOM) {
    throw resourceLimitError("ROOM_STORY_LIMIT");
  }
}

export async function enforceParticipantCapacity(roomId: string, userId: string) {
  const existing = await db.query.roomParticipants.findFirst({
    where: sql`${schema.roomParticipants.roomId} = ${roomId}
      AND ${schema.roomParticipants.userId} = ${userId}`,
  });
  if (existing) return;

  const [participantCount] = await db
    .select({ value: count() })
    .from(schema.roomParticipants)
    .where(eq(schema.roomParticipants.roomId, roomId));

  if ((participantCount?.value ?? 0) >= MAX_PARTICIPANTS_PER_ROOM) {
    throw resourceLimitError("ROOM_PARTICIPANT_LIMIT");
  }
}
