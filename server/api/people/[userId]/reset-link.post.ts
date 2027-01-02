import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "#server/db";

const RESET_LINK_LIFETIME_MS = 24 * 60 * 60 * 1000;

/** A one-time link for choosing a new password, for the admin to pass on. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  const target = await db.query.user.findFirst({
    where: and(eq(schema.user.id, getRouterParam(event, "userId")!), isNull(schema.user.deactivatedAt)),
  });
  if (!target) throw createError({ statusCode: 404, message: "Person not found." });

  // The record Better Auth's own `/reset-password` endpoint looks up and consumes.
  const token = createLinkToken();
  const { internalAdapter } = await createAuth(event).$context;
  await internalAdapter.createVerificationValue({
    identifier: `reset-password:${token}`,
    value: target.id,
    expiresAt: new Date(Date.now() + RESET_LINK_LIFETIME_MS),
  });

  setResponseHeader(event, "Cache-Control", "no-store");
  return { token };
});
