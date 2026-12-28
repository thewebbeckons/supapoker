import { and, eq } from "drizzle-orm";
import { db, schema } from "hub:db";

export default defineEventHandler(async (event) => {
  const { workspace } = await requireWorkspace(event, "admin");
  const i = schema.workspaceInvites;
  const [row] = await db.delete(i).where(and(eq(i.workspaceId, workspace.id), eq(i.id, getRouterParam(event, "id")!)))
    .returning({ id: i.id });
  if (!row) throw createError({ statusCode: 404, message: "Invite not found." });
  return { ok: true };
});
