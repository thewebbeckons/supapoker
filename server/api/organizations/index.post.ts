import { db, schema } from "hub:db";
import { z } from "zod";
import type { Organization } from "#shared/types/planning";

const createOrganizationSchema = z.object({ name: z.string().trim().min(2).max(60) });

export default defineEventHandler(async (event): Promise<Organization> => {
  const user = await requireAppUser(event);
  const { name } = await readValidatedBody(event, createOrganizationSchema.parse);
  const id = crypto.randomUUID();
  const slug = uniqueSlug(name, id, "org");

  await db.batch([
    db.insert(schema.organizations).values({ id, name, slug, createdByUserId: user.id }),
    db.insert(schema.organizationMembers).values({ organizationId: id, userId: user.id, role: "owner" }),
  ]);

  setResponseStatus(event, 201);
  return { id, name, slug, role: "owner" };
});
