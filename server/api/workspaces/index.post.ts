import { db, schema } from "hub:db";
import { z } from "zod";
import { slugify } from "#shared/utils/planning";

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(60),
  itemPrefix: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9]{1,5}$/, "Use 2–6 letters or numbers, starting with a letter."),
});

export default defineEventHandler(async (event) => {
  const user = await requireRegisteredAppUser(event);
  const body = await readValidatedBody(event, createWorkspaceSchema.parse);
  const id = crypto.randomUUID();
  // The suffix keeps slugs unique without revealing which names are taken.
  const slug = `${slugify(body.name) || "workspace"}-${id.slice(0, 6)}`;

  const [rows] = await db.batch([
    db.insert(schema.workspaces).values({
      id,
      name: body.name,
      slug,
      itemPrefix: body.itemPrefix,
      createdByUserId: user.id,
    }).returning(),
    db.insert(schema.workspaceMembers).values({ workspaceId: id, userId: user.id, role: "owner" }),
  ]);

  setResponseStatus(event, 201);
  return mapWorkspace(rows[0]!, "owner");
});
