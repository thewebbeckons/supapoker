import { and, eq, sql, ne } from "drizzle-orm";
import { db, schema } from "hub:db";
import { z } from "zod";
import { ORGANIZATION_ROLES, WORKSPACE_ROLES } from "#shared/utils/planning";

export default defineEventHandler(async (event) => {
  const { organization, user, role } = await requireOrganization(event, "admin");
  const body = await readValidatedBody(
    event,
    z.object({
      email: z.string().trim().toLowerCase().email().max(254),
      role: z.enum(ORGANIZATION_ROLES),
      workspaces: z.array(z.object({ workspaceId: z.string(), role: z.enum(WORKSPACE_ROLES) })).default([]),
    }).parse,
  );
  const { organizationMembers: m, organizationInvites: i, user: u, workspaces: w } = schema;
  const organizationId = organization.id;
  if (role !== "owner" && body.role === "owner")
    throw createError({ statusCode: 403, message: "Only owners can invite an owner." });
  const [existing] = await db
    .select({ id: m.userId })
    .from(m)
    .innerJoin(u, eq(u.id, m.userId))
    .where(and(eq(m.organizationId, organizationId), sql`lower(${u.email})=${body.email}`));
  if (existing)
    throw createError({ statusCode: 409, message: "This address already belongs to an organization member." });
  const spaces = await db.select({ id: w.id }).from(w).where(eq(w.organizationId, organizationId));
  if (body.workspaces.some((x) => !spaces.some((s) => s.id === x.workspaceId)))
    throw createError({ statusCode: 400, message: "Choose workspaces in this organization." });
  const values = {
    ...body,
    organizationId,
    workspaces: body.role === "member" ? body.workspaces : [],
    invitedByUserId: user.id,
    expiresAt: new Date(Date.now() + 14 * 86400000),
  };
  const [saved] = await db
    .insert(i)
    .values({ ...values, id: crypto.randomUUID() })
    .onConflictDoUpdate({
      target: [i.organizationId, i.email],
      set: values,
      setWhere: role === "owner" ? undefined : ne(i.role, "owner"),
    })
    .returning({ id: i.id });
  if (!saved) throw createError({ statusCode: 403, message: "Only owners can edit an owner invitation." });
  const sent = await notifyInvite(event, body.email, organization.name).then(
    () => true,
    () => false,
  );
  return { ...saved, sent };
});
