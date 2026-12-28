import { and, eq, exists } from "drizzle-orm";
import { db, schema } from "hub:db";
import { z } from "zod";

export default defineEventHandler(async (event) => {
  const { workspace, user, role } = await requireWorkspace(event, "admin");
  const { name } = await readValidatedBody(event, z.object({ name: z.string().trim().min(2).max(60) }).strict().parse);
  const m = schema.workspaceMembers;
  const authorized = exists(db.select().from(m).where(and(
    eq(m.workspaceId, workspace.id), eq(m.userId, user.id), eq(m.role, role),
  )));
  const w = schema.workspaces;
  const [row] = await db.update(w).set({ name, updatedAt: new Date() })
    .where(and(eq(w.id, workspace.id), authorized)).returning();
  if (!row) throw createError({ statusCode: 409, message: "Workspace access changed." });
  return mapWorkspace(row, role);
});
