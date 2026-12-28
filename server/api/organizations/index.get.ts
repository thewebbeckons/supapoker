import { asc, eq } from "drizzle-orm";
import { db, schema } from "hub:db";
import type { Organization } from "#shared/types/planning";

export default defineEventHandler(async (event): Promise<Organization[]> => {
  const user = await requireAppUser(event);
  return db
    .select({
      id: schema.organizations.id,
      name: schema.organizations.name,
      slug: schema.organizations.slug,
      role: schema.organizationMembers.role,
    })
    .from(schema.organizationMembers)
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.organizationMembers.organizationId))
    .where(eq(schema.organizationMembers.userId, user.id))
    .orderBy(asc(schema.organizations.name));
});
