import { and, eq, isNull, sql } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import { ACCOUNT_ROLES } from "#shared/utils/planning";

const changeSchema = z.union([
  z.object({ role: z.enum(ACCOUNT_ROLES) }).strict(),
  z.object({ active: z.boolean() }).strict(),
]);

/** Changes someone's role, or turns their account off or back on. */
export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event);
  const userId = getRouterParam(event, "userId")!;
  const change = await readValidatedBody(event, changeSchema.parse);
  if ("active" in change && !change.active && userId === admin.id) {
    throw createError({ statusCode: 400, message: "You can't turn off your own account. Ask another admin." });
  }

  const { user, session, timeEntries } = schema;
  const target = await db.query.user.findFirst({ where: eq(user.id, userId) });
  if (!target) throw createError({ statusCode: 404, message: "Person not found." });

  const affected = new Set((await listWorkspacesFor(target)).map(workspace => workspace.id));
  const losesAdmin = "role" in change ? change.role !== "admin" : !change.active;
  // Checked in the write itself, so two admins can't demote each other at once.
  const anotherAdmin = sql`exists (select 1 from ${user} other where other.id <> ${userId} and other.role = 'admin' and other.deactivatedAt is null)`;

  const [updated] = await db
    .update(user)
    .set({
      ...("role" in change ? { role: change.role } : { deactivatedAt: change.active ? null : new Date() }),
      updatedAt: new Date(),
    })
    .where(and(
      eq(user.id, userId),
      losesAdmin && target.role === "admin" && !target.deactivatedAt ? anotherAdmin : undefined,
    ))
    .returning();
  if (!updated) throw createError({ statusCode: 409, message: "Make someone else an admin first." });

  if (updated.deactivatedAt) {
    await db.batch([
      db.delete(session).where(eq(session.userId, userId)),
      db.update(timeEntries)
        .set({ durationSeconds: sql`max(1, unixepoch() - ${timeEntries.startedAt})`, updatedAt: new Date() })
        .where(and(eq(timeEntries.userId, userId), isNull(timeEntries.durationSeconds))),
    ]);
  }

  for (const workspace of await listWorkspacesFor(updated)) affected.add(workspace.id);
  await syncRoomSessions(event, affected);
  return { role: updated.role, active: !updated.deactivatedAt };
});
