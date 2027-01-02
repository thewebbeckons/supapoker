import { and, eq, gt } from "drizzle-orm";
import { schema } from "#server/db";

/** Matches the live invite a link's token belongs to. */
export async function inviteForToken(token: string) {
  return and(eq(schema.invites.tokenHash, await sha256(token)), gt(schema.invites.expiresAt, new Date()));
}

export function inviteGoneError() {
  return createError({ statusCode: 404, message: "This invite link has expired or was replaced. Ask an admin for a new one." });
}
