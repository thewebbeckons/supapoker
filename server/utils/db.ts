import { eq } from "drizzle-orm";
import { db, schema } from "#server/db";
import type { CurrentUser } from "~/composables/useCurrentUser";
import { requireRoomSessionNamespace } from "./cloudflare";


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

export function avatarUrlFromPath(path: string | null | undefined, version?: Date | string | number | null) {
  if (!path) return null;
  const url = path.startsWith("http://") || path.startsWith("https://") ? path : `/api/avatars/${path}`;
  if (!version) return url;

  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}t=${encodeURIComponent(new Date(version).toISOString())}`;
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

export function getRoomSessionStub(event: Parameters<typeof requireRoomSessionNamespace>[0], roomId: string) {
  return requireRoomSessionNamespace(event).getByName(roomId);
}
