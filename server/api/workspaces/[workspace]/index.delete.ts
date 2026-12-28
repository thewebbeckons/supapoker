import { and, eq, exists } from "drizzle-orm";
import { db, schema } from "hub:db";
import { z } from "zod";

export default defineEventHandler(async (event) => {
  const { workspace, user, role } = await requireWorkspace(event, "owner");
  const { name } = await readValidatedBody(event, z.object({ name: z.string() }).strict().parse);
  const m = schema.workspaceMembers;
  const authorized = exists(db.select().from(m).where(and(
    eq(m.workspaceId, workspace.id), eq(m.userId, user.id), eq(m.role, role),
  )));
  const w = schema.workspaces;
  const [row] = await db.delete(w).where(and(eq(w.id, workspace.id), eq(w.name, name), authorized)).returning({ id: w.id });
  if (!row) throw createError({ statusCode: 400, message: "Enter the current workspace name exactly." });
  return { ok: true };
});
