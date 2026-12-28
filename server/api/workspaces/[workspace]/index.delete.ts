import { and, eq } from "drizzle-orm";
import { db, schema } from "hub:db";

export default defineEventHandler(async (event) => {
  const { workspace } = await requireWorkspace(event, "admin");
  const name = getHeader(event, "x-confirm-name");
  if (!name || name !== encodeURIComponent(workspace.name))
    throw createError({ statusCode: 400, message: "Enter the current name exactly." });
  const w = schema.workspaces;
  const [row] = await db
    .delete(w)
    .where(and(eq(w.id, workspace.id), eq(w.name, workspace.name)))
    .returning({ id: w.id });
  if (!row) throw createError({ statusCode: 400, message: "Enter the current workspace name exactly." });
  // TODO poker bridge: await clearPokerTable(event,workspace.id);
  return { ok: true };
});
