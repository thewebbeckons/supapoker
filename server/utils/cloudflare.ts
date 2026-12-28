import type { H3Event } from "h3";
import type { DurableObjectNamespace, R2Bucket } from "@cloudflare/workers-types";
import type { RoomSession } from "../durable-objects/room-session";

export interface AppEnv {
  ROOM_SESSION?: DurableObjectNamespace<RoomSession>;
  AVATARS?: R2Bucket;
  BETTER_AUTH_SECRET?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
}

export function getCloudflareEnv(event: H3Event): AppEnv {
  return (event.context.cloudflare?.env as AppEnv | undefined) ?? {};
}

export function requireAvatarBucket(event: H3Event) {
  const { AVATARS } = getCloudflareEnv(event);
  if (!AVATARS) throw createError({ statusCode: 500, message: "The AVATARS bucket is not configured." });
  return AVATARS;
}

export function requireRoomSessionNamespace(event: H3Event) {
  const { ROOM_SESSION } = getCloudflareEnv(event);
  if (!ROOM_SESSION) throw createError({ statusCode: 500, message: "The ROOM_SESSION binding is not configured." });
  return ROOM_SESSION;
}
