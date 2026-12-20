import { and, asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "hub:db";
import type { CurrentUser } from "~/composables/useCurrentUser";
import type { Player, Room, RoomMetadataState } from "~/types/room";
import { DEFAULT_CARD_VALUES, isCardDeckId } from "~/utils/card-decks";
import { requireRoomSessionNamespace } from "./cloudflare";

function toIso(value: Date | string | number | null | undefined) {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  return new Date(value).toISOString();
}

/**
 * D1 rejects any statement that binds more than 100 parameters, so multi-row
 * `IN (...)` lookups must be split to stay under that ceiling.
 */
export const D1_MAX_BOUND_PARAMETERS = 100;

export function chunk<T>(items: readonly T[], size: number): T[][] {
  if (size < 1) throw new Error("Chunk size must be positive.");
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

const ROOM_SESSION_NOT_FOUND_MESSAGES = new Set([
  "Story not found.",
]);

/**
 * Errors the room Durable Object throws when a request races a state change
 * (voting closed, story moved on, room deleted, completed story edited).
 * They are expected outcomes of concurrent use, so they surface as 409s
 * rather than 500s.
 */
const ROOM_SESSION_CONFLICT_MESSAGES = new Set([
  "Voting is closed for this story.",
  "Story is not accepting votes.",
  "Room has been deleted.",
  "Completed stories can't be edited.",
  "Votes have not been revealed for this story.",
]);

const ROOM_SESSION_BAD_REQUEST_MESSAGES = new Set([
  "Completed stories cannot be made active.",
  "Only active or voted stories can start voting.",
  "Only voting stories can stop voting.",
  "Only voted stories can be completed.",
]);

export function toRoomSessionHttpError(error: unknown) {
  if (error instanceof Error) {
    if (ROOM_SESSION_NOT_FOUND_MESSAGES.has(error.message)) {
      return createError({ statusCode: 404, message: error.message });
    }
    if (ROOM_SESSION_CONFLICT_MESSAGES.has(error.message)) {
      return createError({ statusCode: 409, message: error.message });
    }
    if (ROOM_SESSION_BAD_REQUEST_MESSAGES.has(error.message)) {
      return createError({ statusCode: 400, message: error.message });
    }
    if (error.message === "Invalid vote value.") {
      return createError({ statusCode: 400, message: "That card is not part of this room's deck." });
    }
  }
  return error;
}

export function mapRoom(row: typeof schema.rooms.$inferSelect): Room {
  let cardValues: string[] = [...DEFAULT_CARD_VALUES];
  try {
    const parsed: unknown = JSON.parse(row.cardValues);
    if (Array.isArray(parsed) && parsed.every(value => typeof value === "string")) {
      cardValues = parsed;
    }
  } catch {
    // Preserve the original deck for rows created before card styles existed.
  }

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    adminUserId: row.adminUserId,
    cardDeckId: isCardDeckId(row.cardDeckId) ? row.cardDeckId : "modified-fibonacci",
    cardValues,
    activeStoryTitle: row.activeStoryTitle ?? null,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
    created_at: toIso(row.createdAt),
    updated_at: toIso(row.updatedAt),
  };
}

export function avatarUrlFromPath(path: string | null | undefined, version?: Date | string | number | null) {
  if (!path) return null;
  const url = path.startsWith("http://") || path.startsWith("https://") ? path : `/api/avatars/${path}`;
  if (!version) return url;

  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}t=${encodeURIComponent(toIso(version))}`;
}

export async function ensureProfileForUser(user: Pick<CurrentUser, "id" | "email" | "name" | "image">) {
  const existing = await db.query.profiles.findFirst({
    where: eq(schema.profiles.userId, user.id),
  });

  if (existing) return existing;

  const [profile] = await db
    .insert(schema.profiles)
    .values({
      userId: user.id,
      name: user.name || user.email,
      avatarPath: user.image ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .onConflictDoNothing()
    .returning();

  if (profile) return profile;

  return await db.query.profiles.findFirst({
    where: eq(schema.profiles.userId, user.id),
  });
}

export async function getRoomById(roomId: string) {
  const row = await db.query.rooms.findFirst({
    where: eq(schema.rooms.id, roomId),
  });

  return row ? mapRoom(row) : null;
}

export async function isRoomParticipant(roomId: string, userId: string) {
  const participant = await db.query.roomParticipants.findFirst({
    where: and(
      eq(schema.roomParticipants.roomId, roomId),
      eq(schema.roomParticipants.userId, userId),
    ),
  });

  return Boolean(participant);
}

export async function requireRoom(roomId: string) {
  const room = await getRoomById(roomId);
  if (!room) {
    throw createError({
      statusCode: 404,
      message: "Room not found.",
    });
  }
  return room;
}

export async function requireRoomParticipant(roomId: string, userId: string) {
  const room = await requireRoom(roomId);
  const isParticipant = await isRoomParticipant(roomId, userId);

  if (!isParticipant && room.adminUserId !== userId) {
    throw createError({
      statusCode: 403,
      message: "Join this room before accessing it.",
    });
  }

  return room;
}

export async function requireRoomAdmin(roomId: string, userId: string) {
  const room = await requireRoomParticipant(roomId, userId);
  if (room.adminUserId !== userId) {
    throw createError({
      statusCode: 403,
      message: "Only the room admin can do that.",
    });
  }
  return room;
}

export async function listRoomPlayers(roomId: string, adminUserId: string): Promise<Player[]> {
  const participants = await db
    .select()
    .from(schema.roomParticipants)
    .where(eq(schema.roomParticipants.roomId, roomId))
    .orderBy(asc(schema.roomParticipants.joinedAt));

  const userIds = Array.from(new Set([
    adminUserId,
    ...participants.map(participant => participant.userId),
  ]));

  const idChunks = chunk(userIds, D1_MAX_BOUND_PARAMETERS - 10);
  const [profileChunks, userChunks] = await Promise.all([
    Promise.all(idChunks.map(ids =>
      db.select().from(schema.profiles).where(inArray(schema.profiles.userId, ids)))),
    Promise.all(idChunks.map(ids =>
      db
        .select({ id: schema.user.id, isAnonymous: schema.user.isAnonymous })
        .from(schema.user)
        .where(inArray(schema.user.id, ids)))),
  ]);
  const profiles = profileChunks.flat();
  const users = userChunks.flat();

  const profileMap = new Map(profiles.map(profile => [profile.userId, profile]));
  const anonymousMap = new Map(users.map(user => [user.id, user.isAnonymous === true]));

  return userIds.map((userId) => {
    const profile = profileMap.get(userId);
    return {
      id: userId,
      name: profile?.name ?? "Unknown user",
      avatar: avatarUrlFromPath(profile?.avatarPath, profile?.updatedAt) ?? `https://api.dicebear.com/7.x/avataaars/svg?seed=${userId}`,
      isModerator: userId === adminUserId,
      isOnline: false,
      isAnonymous: anonymousMap.get(userId) ?? false,
    };
  });
}

export async function getRoomMetadataSnapshot(roomId: string): Promise<RoomMetadataState> {
  const room = await requireRoom(roomId);
  const players = await listRoomPlayers(roomId, room.adminUserId);

  return {
    room,
    players,
  };
}

export function getRoomSessionStub(event: Parameters<typeof requireRoomSessionNamespace>[0], roomId: string) {
  return requireRoomSessionNamespace(event).getByName(roomId);
}
