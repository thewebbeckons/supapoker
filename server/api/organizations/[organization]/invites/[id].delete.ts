import { and, eq, ne } from "drizzle-orm";
import { db, schema } from "hub:db";
export default defineEventHandler(async (event) => {
  const { organization, role } = await requireOrganization(event, "admin");
  const i = schema.organizationInvites;
  const [row] = await db
    .delete(i)
    .where(
      and(
        eq(i.organizationId, organization.id),
        eq(i.id, getRouterParam(event, "id")!),
        role === "owner" ? undefined : ne(i.role, "owner"),
      ),
    )
    .returning();
  if (!row) throw createError({ statusCode: 404, message: "Invitation unavailable." });
  return { ok: true };
});
