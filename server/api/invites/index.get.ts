import { and, eq, gt } from "drizzle-orm";
import { db, schema } from "hub:db";
export default defineEventHandler(async (event) => {
  const user = await requireAppUser(event);
  if (!user.emailVerified) return [];
  const { organizationInvites: i, organizations: o } = schema;
  return db
    .select({ id: i.id, name: o.name, role: i.role })
    .from(i)
    .innerJoin(o, eq(o.id, i.organizationId))
    .where(and(eq(i.email, user.email.toLowerCase()), gt(i.expiresAt, new Date())));
});
