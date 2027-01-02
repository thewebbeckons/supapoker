import { and, eq } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";

export default defineEventHandler(async (event) => {
  const { workspace } = await requireWorkspace(event, "admin");
  const { name } = await readValidatedBody(
    event,
    z.object({ name: z.string().trim().min(2).max(60) }).strict().parse,
  );
  const w = schema.workspaces;
  const [row] = await db
    .update(w)
    .set({ name, updatedAt: new Date() })
    .where(and(eq(w.id, workspace.id)))
    .returning();
  if (!row) throw createError({ statusCode: 409, message: "Workspace access changed." });
  return { name: row.name };
});
