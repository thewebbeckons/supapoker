import { eq, inArray } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import { ACCOUNT_ROLES, WORKSPACE_ROLES } from "#shared/utils/planning";

const INVITE_LIFETIME_MS = 14 * 24 * 60 * 60 * 1000;

const inviteSchema = z.object({
  email: z.email().trim().toLowerCase().max(254),
  role: z.enum(ACCOUNT_ROLES),
  workspaces: z.array(z.object({ workspaceId: z.string(), role: z.enum(WORKSPACE_ROLES) })).max(50).default([]),
});

/**
 * Invites someone, or replaces the invite for that address. The token comes
 * back once, for the admin to share as a link; any earlier link stops working.
 */
export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event);
  const body = await readValidatedBody(event, inviteSchema.parse);

  const existing = await db.query.user.findFirst({ where: eq(schema.user.email, body.email) });
  if (existing) {
    throw createError({
      statusCode: 409,
      message: existing.deactivatedAt
        ? "That person's account is turned off. Turn it back on instead."
        : "That person already has an account.",
    });
  }

  // Admins open every workspace, so listing some for them would mean nothing.
  const workspaces = body.role === "admin" ? [] : body.workspaces;
  if (workspaces.length) {
    const ids = [...new Set(workspaces.map(entry => entry.workspaceId))];
    const found = await db.select({ id: schema.workspaces.id }).from(schema.workspaces).where(inArray(schema.workspaces.id, ids));
    if (found.length !== workspaces.length) throw createError({ statusCode: 400, message: "Choose each workspace once." });
  }

  const token = createLinkToken();
  const values = {
    email: body.email,
    role: body.role,
    workspaces,
    tokenHash: await sha256(token),
    invitedByUserId: admin.id,
    expiresAt: new Date(Date.now() + INVITE_LIFETIME_MS),
  };
  await db.insert(schema.invites)
    .values({ id: crypto.randomUUID(), ...values })
    .onConflictDoUpdate({ target: schema.invites.email, set: values });

  setResponseHeader(event, "Cache-Control", "no-store");
  return { token };
});
