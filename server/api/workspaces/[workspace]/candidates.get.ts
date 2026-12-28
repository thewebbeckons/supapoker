import { and, eq, isNull, notExists } from "drizzle-orm";
import { db, schema } from "#server/db";
import type { Person } from "#shared/types/planning";

/** People who could be added to the workspace. Admins already have access. */
export default defineEventHandler(async (event): Promise<Person[]> => {
  const { workspace } = await requireWorkspace(event, "admin");
  const { user, workspaceMembers } = schema;
  const rows = await db.select({ id: user.id }).from(user).where(and(
    eq(user.role, "member"),
    isNull(user.deactivatedAt),
    notExists(db.select().from(workspaceMembers).where(and(
      eq(workspaceMembers.workspaceId, workspace.id),
      eq(workspaceMembers.userId, user.id),
    ))),
  ));
  return [...(await loadPeople(rows.map(row => row.id))).values()].sort((a, b) => a.name.localeCompare(b.name));
});
