import { and, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "hub:db";
import { z } from "zod";

export default defineEventHandler(async (event) => {
  const user = await requireAppUser(event);
  if (!user.emailVerified) throw createError({ statusCode: 403, message: "Verify your email first." });
  const { accept } = await readValidatedBody(event, z.object({ accept: z.boolean() }).parse);
  const { organizationInvites: i, organizationMembers: m, workspaceMembers: w } = schema;
  const valid = and(
    eq(i.id, getRouterParam(event, "id")!),
    eq(i.email, user.email.toLowerCase()),
    gt(i.expiresAt, sql`unixepoch()`),
  );
  const consume = db.delete(i).where(valid).returning({ id: i.id });
  // Read current assignments inside the batch, never from a client snapshot.
  const removed = accept
    ? (
        await db.batch([
          db
            .insert(m)
            .select(sql`select organization_id,${user.id},role,unixepoch() from ${i} where ${valid}`)
            .onConflictDoNothing(),
          db
            .insert(w)
            .select(
              sql`select ws.id,${user.id},json_extract(j.value,'$.role'),unixepoch()
 from ${i} join json_each(organization_invites.workspaces) j join workspaces ws
 on ws.id=json_extract(j.value,'$.workspaceId') and ws.organization_id=organization_invites.organization_id
 where ${valid} and organization_invites.role='member'`,
            )
            .onConflictDoNothing(),
          consume,
        ])
      )[2]
    : await consume;
  if (!removed.length) throw createError({ statusCode: 404, message: "This invitation is no longer available." });
  return { ok: true };
});
