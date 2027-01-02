import { and, eq, isNull, sql } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import { WORKSPACE_ROLES } from "#shared/utils/planning";

/** PATCH adds someone or changes their role; DELETE takes their access away. */
export default defineEventHandler(async (event) => {
  assertMethod(event, ["PATCH", "DELETE"]);
  const { workspace } = await requireWorkspace(event, "admin");
  const userId = getRouterParam(event, "userId")!;
  const { user, workspaceMembers, timeEntries } = schema;

  const target = await db.query.user.findFirst({ where: and(eq(user.id, userId), isNull(user.deactivatedAt)) });
  if (!target) throw createError({ statusCode: 404, message: "Person not found." });
  if (target.role === "admin") throw createError({ statusCode: 400, message: "Admins always have access to every workspace." });

  if (event.method === "DELETE") {
    await db.batch([
      db.delete(workspaceMembers).where(and(eq(workspaceMembers.workspaceId, workspace.id), eq(workspaceMembers.userId, userId))),
      db.update(timeEntries)
        .set({ durationSeconds: sql`max(1, unixepoch() - ${timeEntries.startedAt})`, updatedAt: new Date() })
        .where(and(eq(timeEntries.workspaceId, workspace.id), eq(timeEntries.userId, userId), isNull(timeEntries.durationSeconds))),
    ]);
  } else {
    const { role } = await readValidatedBody(event, z.object({ role: z.enum(WORKSPACE_ROLES) }).parse);
    await db.insert(workspaceMembers)
      .values({ workspaceId: workspace.id, userId, role })
      .onConflictDoUpdate({ target: [workspaceMembers.workspaceId, workspaceMembers.userId], set: { role } });
  }

  await syncRoomSessions(event, [workspace.id]);
  return { ok: true };
});
