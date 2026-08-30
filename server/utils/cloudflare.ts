import type { H3Event } from "h3";
import type { DurableObjectNamespace } from "@cloudflare/workers-types";
import type { RoomSession } from "../durable-objects/room-session";

export interface AppEnv {
  ROOM_SESSION?: DurableObjectNamespace<RoomSession>;
  MAINTENANCE_SECRET?: string;
  TURNSTILE_SECRET_KEY?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
}

export function getCloudflareEnv(event: H3Event): AppEnv {
  const req = event.node.req as typeof event.node.req & {
    runtime?: { cloudflare?: { env?: AppEnv } };
  };

  return req.runtime?.cloudflare?.env ?? (event.context.cloudflare?.env as AppEnv | undefined) ?? {};
}

export function requireRoomSessionNamespace(event: H3Event) {
  const env = getCloudflareEnv(event);
  if (!env.ROOM_SESSION) {
    throw createError({
      statusCode: 500,
      message: "Room realtime binding is not configured.",
    });
  }
  return env.ROOM_SESSION;
}
