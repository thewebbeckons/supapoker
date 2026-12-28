import { and, eq, exists, ne } from "drizzle-orm";
import { db, schema } from "hub:db";
import { z } from "zod";
import { WORKSPACE_ROLES } from "#shared/utils/planning";
import { canManageMember } from "../../../../../app/components/workspace/roles";

export default defineEventHandler(async (event) => {
  const { workspace, user, role } = await requireWorkspace(event, "requester");
  const userId = getRouterParam(event, "userId")!;
  const leaving = event.method === "DELETE" && userId === user.id;
  if (!["PATCH", "DELETE"].includes(event.method)) throw createError({ statusCode: 405 });
  const next = event.method === "PATCH"
    ? (await readValidatedBody(event, z.object({ role: z.enum(WORKSPACE_ROLES) }).parse)).role
    : undefined;
  const target = await requireWorkspaceMember(workspace.id, userId);
  if (!leaving && !canManageMember(role, target.role, next)) {
    throw createError({ statusCode: 403, message: "You can't make this membership change." });
  }

  // Recheck both roles and the remaining owner in the write itself.
  const m = schema.workspaceMembers;
  const scope = eq(m.workspaceId, workspace.id);
  const where = and(scope, eq(m.userId, userId), eq(m.role, target.role),
    exists(db.select().from(m).where(and(scope, eq(m.userId, user.id), eq(m.role, role)))),
    target.role === "owner" && next !== "owner"
      ? exists(db.select().from(m).where(and(scope, ne(m.userId, userId), eq(m.role, "owner"))))
      : undefined);
  const rows = next
    ? await db.update(m).set({ role: next }).where(where).returning()
    : await db.delete(m).where(where).returning();
  if (!rows.length) throw createError({ statusCode: 409, message: "Refresh the member list and make sure another owner remains." });
  return { ok: true };
});
