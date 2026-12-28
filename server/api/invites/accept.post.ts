import { eq, inArray } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";

const acceptSchema = z.object({
  token: z.string().max(100),
  name: z.string().trim().min(2).max(80),
  password: z.string().min(MIN_PASSWORD_LENGTH).max(128),
});

/** Public. Creates the account an invite is for; the client then signs in. */
export default defineEventHandler(async (event) => {
  const { token, name, password } = await readValidatedBody(event, acceptSchema.parse);
  const matchesToken = await inviteForToken(token);
  const invite = await db.query.invites.findFirst({ where: matchesToken });
  if (!invite) throw inviteGoneError();

  const passwordHash = await hashPassword(event, password);
  const ids = invite.workspaces.map(entry => entry.workspaceId);
  const existing = ids.length
    ? await db.select({ id: schema.workspaces.id }).from(schema.workspaces).where(inArray(schema.workspaces.id, ids))
    : [];

  // Deleting the row claims the invite, so its link can only be used once.
  const [claimed] = await db.delete(schema.invites).where(matchesToken).returning();
  if (!claimed) throw inviteGoneError();

  const userId = crypto.randomUUID();
  const memberships = claimed.workspaces
    .filter(entry => existing.some(workspace => workspace.id === entry.workspaceId))
    .map(entry => ({ ...entry, userId }));
  try {
    await db.batch([
      ...createAccountStatements({ id: userId, name, email: claimed.email, role: claimed.role, passwordHash }),
      ...memberships.map(values => db.insert(schema.workspaceMembers).values(values)),
    ]);
  } catch (error) {
    const taken = await db.query.user.findFirst({ where: eq(schema.user.email, claimed.email) });
    if (taken) throw createError({ statusCode: 409, message: "You already have an account. Sign in instead." });
    // Put the invite back, so the link still works for another try.
    await db.insert(schema.invites).values(claimed).onConflictDoNothing();
    throw error;
  }

  await syncRoomSessions(event, memberships.map(entry => entry.workspaceId));
  return { email: claimed.email };
});
