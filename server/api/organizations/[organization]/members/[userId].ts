import { and, eq, exists, ne, sql, inArray, isNull, notExists } from "drizzle-orm";
import { db, schema } from "hub:db";
import { z } from "zod";
import { ORGANIZATION_ROLES } from "#shared/utils/planning";
import { canManageMember } from "../../../../../app/components/organization/roles";

export default defineEventHandler(async (event) => {
  const { organization, user, role } = await requireOrganization(event);
  const userId = getRouterParam(event, "userId")!;
  const leaving = event.method === "DELETE" && userId === user.id;
  if (!["PATCH", "DELETE"].includes(event.method)) throw createError({ statusCode: 405 });
  const next =
    event.method === "PATCH"
      ? (await readValidatedBody(event, z.object({ role: z.enum(ORGANIZATION_ROLES) }).parse)).role
      : undefined;
  const target = await db.query.organizationMembers.findFirst({
    where: and(
      eq(schema.organizationMembers.organizationId, organization.id),
      eq(schema.organizationMembers.userId, userId),
    ),
  });
  if (!target) throw createError({ statusCode: 404 });
  if (!leaving && !canManageMember(role, target.role, next)) {
    throw createError({ statusCode: 403, message: "You can't make this membership change." });
  }

  // Recheck both roles and the remaining owner in the write itself.
  const m = schema.organizationMembers;
  const scope = eq(m.organizationId, organization.id);
  const where = and(
    scope,
    eq(m.userId, userId),
    eq(m.role, target.role),
    exists(
      db
        .select()
        .from(m)
        .where(and(scope, eq(m.userId, user.id), eq(m.role, role))),
    ),
    target.role === "owner" && next !== "owner"
      ? exists(
          db
            .select()
            .from(m)
            .where(and(scope, ne(m.userId, userId), eq(m.role, "owner"))),
        )
      : undefined,
  );
  const { workspaces, workspaceMembers: a, timeEntries: t } = schema;
  const spaces = db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.organizationId, organization.id));
  const gone = notExists(
    db
      .select()
      .from(m)
      .where(and(scope, eq(m.userId, userId))),
  );
  const rows = next
    ? await db.update(m).set({ role: next }).where(where).returning()
    : (
        await db.batch([
          db.delete(m).where(where).returning(),
          db.delete(a).where(and(gone, eq(a.userId, userId), inArray(a.workspaceId, spaces))),
          db
            .update(t)
            .set({ durationSeconds: sql`max(1,unixepoch()-${t.startedAt})`, updatedAt: new Date() })
            .where(and(gone, eq(t.userId, userId), inArray(t.workspaceId, spaces), isNull(t.durationSeconds))),
        ])
      )[0];
  if (!rows.length)
    throw createError({
      statusCode: 409,
      message: "Refresh the member list and make sure another owner remains.",
    });
  return { ok: true };
});
