import { and, eq, exists } from "drizzle-orm";
import { db, schema } from "hub:db";
import { z } from "zod";

export default defineEventHandler(async (event) => {
  const { organization, user, role } = await requireOrganization(event, "admin");
  const { name } = await readValidatedBody(
    event,
    z.object({ name: z.string().trim().min(2).max(60) }).strict().parse,
  );
  const m = schema.organizationMembers;
  const authorized = exists(
    db
      .select()
      .from(m)
      .where(and(eq(m.organizationId, organization.id), eq(m.userId, user.id), eq(m.role, role))),
  );
  const w = schema.organizations;
  const [row] = await db
    .update(w)
    .set({ name, updatedAt: new Date() })
    .where(and(eq(w.id, organization.id), authorized))
    .returning();
  if (!row) throw createError({ statusCode: 409, message: "Organization access changed." });
  return { name: row.name };
});
