import { eq } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import { slugify } from "#shared/utils/planning";
import { DEFAULT_CARD_VALUES } from "~/utils/card-decks";

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(60),
  itemPrefix: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9]{1,5}$/, "Use 2–6 letters or numbers, starting with a letter."),
});

export default defineEventHandler(async (event) => {
  const user = await requireAdmin(event);
  const { name, itemPrefix } = await readValidatedBody(event, createWorkspaceSchema.parse);
  const id = crypto.randomUUID();
  const base = slugify(name) || "workspace";
  const taken = await db.query.workspaces.findFirst({ where: eq(schema.workspaces.slug, base) });
  const slug = taken ? `${base}-${id.slice(0, 6)}` : base;

  const [rows] = await db.batch([
    db.insert(schema.workspaces).values({ id, name, slug, itemPrefix, createdByUserId: user.id }).returning(),
    db.insert(schema.pokerTables).values({ workspaceId: id, cardValues: DEFAULT_CARD_VALUES }),
  ]);

  setResponseStatus(event, 201);
  return mapWorkspace(rows[0]!, "admin");
});
