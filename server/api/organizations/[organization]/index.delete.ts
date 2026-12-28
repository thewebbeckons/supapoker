import { and, eq, exists } from "drizzle-orm";
import { db, schema } from "hub:db";

export default defineEventHandler(async (event) => {
  const { organization, user, role } = await requireOrganization(event, "owner");
  const name = getHeader(event, "x-confirm-name");
  if (!name || name !== encodeURIComponent(organization.name))
    throw createError({ statusCode: 400, message: "Enter the current name exactly." });
  const m = schema.organizationMembers;
  const authorized = exists(
    db
      .select()
      .from(m)
      .where(and(eq(m.organizationId, organization.id), eq(m.userId, user.id), eq(m.role, role))),
  );
  const w = schema.organizations;
  const ids = await db
    .select({ id: schema.workspaces.id })
    .from(schema.workspaces)
    .where(eq(schema.workspaces.organizationId, organization.id));
  const [row] = await db
    .delete(w)
    .where(and(eq(w.id, organization.id), eq(w.name, organization.name), authorized))
    .returning({ id: w.id });
  if (!row) throw createError({ statusCode: 400, message: "Enter the current organization name exactly." });
  // TODO poker bridge: await Promise.all(ids.map(({id}) => clearPokerTable(event,id)));
  return { ok: true, deletedWorkspaces: ids.length };
});
