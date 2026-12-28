import { db, schema } from "hub:db";
import { z } from "zod";
import { DEFAULT_CARD_VALUES } from "~/utils/card-decks";

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(60),
  itemPrefix: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9]{1,5}$/, "Use 2–6 letters or numbers, starting with a letter."),
});

export default defineEventHandler(async (event) => {
  const { user, organization } = await requireOrganization(event, "admin");
  const body = await readValidatedBody(event, createWorkspaceSchema.parse);
  const id = crypto.randomUUID();

  const [rows] = await db.batch([
    db.insert(schema.workspaces).values({
      id,
      organizationId: organization.id,
      name: body.name,
      slug: uniqueSlug(body.name, id, "workspace"),
      itemPrefix: body.itemPrefix,
      createdByUserId: user.id,
    }).returning(),
    db.insert(schema.pokerTables).values({ workspaceId: id, cardValues: DEFAULT_CARD_VALUES }),
    db.insert(schema.workspaceMembers).values({ workspaceId: id, userId: user.id, role: "admin" }),
  ]);

  setResponseStatus(event, 201);
  return mapWorkspace(rows[0]!, organization, "admin");
});
