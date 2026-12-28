import { and, eq, gt, ne, sql } from "drizzle-orm";
import { db, schema } from "hub:db";
import { z } from "zod";

export default defineEventHandler(async (event) => {
  const user = await requireRegisteredAppUser(event);
  setHeader(event, "Cache-Control", "no-store");
  const { key, accept } = await readValidatedBody(event, z.object({ key: z.string().uuid(), accept: z.boolean() }).parse);
  const token = getCookie(event, `invite-${key}`) ?? "";
  const hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))).toString("hex");
  const i = schema.workspaceInvites;
  const w = schema.workspaces;
  const valid = and(eq(i.tokenHash, hash), gt(i.expiresAt, sql`unixepoch()`), ne(i.role, "owner"));
  const lookup = db.select({ name: w.name, slug: w.slug, role: i.role }).from(i)
    .innerJoin(w, eq(w.id, i.workspaceId)).where(valid);
  // The batch checks validity at acceptance and never overwrites an existing membership.
  const rows = accept ? (await db.batch([
    db.insert(schema.workspaceMembers).select(sql`
      SELECT workspace_id, ${user.id}, role, unixepoch() FROM ${i} WHERE ${valid}
      ON CONFLICT(workspace_id, user_id) DO NOTHING`),
    lookup,
  ]))[1] : await lookup;
  if (!rows[0]) throw createError({ statusCode: 404, message: "This invite is no longer available. Ask for a new link." });
  return rows[0];
});
