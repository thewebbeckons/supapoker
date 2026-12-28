import { and, eq, sql, isNull } from "drizzle-orm";
import { db, schema } from "hub:db";
import { z } from "zod";
import { WORKSPACE_ROLES } from "#shared/utils/planning";
export default defineEventHandler(async (event) => {
  const { workspace } = await requireWorkspace(event, "admin");
  const userId = getRouterParam(event, "userId")!;
  const { organizationMembers: m, workspaceMembers: a, timeEntries: t } = schema;
  const eligible = and(eq(m.organizationId, workspace.organizationId), eq(m.userId, userId), eq(m.role, "member"));
  if (event.method === "DELETE") {
    const [rows] = await db.batch([
      db
        .delete(a)
        .where(
          and(
            eq(a.workspaceId, workspace.id),
            eq(a.userId, userId),
            sql`exists (select 1 from ${m} where ${eligible})`,
          ),
        )
        .returning(),
      db
        .update(t)
        .set({ durationSeconds: sql`max(1,unixepoch()-${t.startedAt})`, updatedAt: new Date() })
        .where(
          and(sql`changes()>0`, eq(t.workspaceId, workspace.id), eq(t.userId, userId), isNull(t.durationSeconds)),
        ),
    ]);
    if (!rows.length) throw createError({ statusCode: 404, message: "No editable membership found." });
  } else {
    assertMethod(event, "PATCH");
    const { role } = await readValidatedBody(event, z.object({ role: z.enum(WORKSPACE_ROLES) }).parse);
    const rows = await db
      .insert(a)
      .select(sql`select ${workspace.id},user_id,${role},unixepoch() from ${m} where ${eligible}`)
      .onConflictDoUpdate({ target: [a.workspaceId, a.userId], set: { role } })
      .returning();
    if (!rows.length)
      throw createError({ statusCode: 400, message: "Choose a regular member of this organization." });
  }
  return { ok: true };
});
