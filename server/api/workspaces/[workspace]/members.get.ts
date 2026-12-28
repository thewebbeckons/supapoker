import { asc, eq } from "drizzle-orm";
import { db, schema } from "hub:db";
import type { WorkspaceMember } from "#shared/types/planning";

export default defineEventHandler(async (event): Promise<WorkspaceMember[]> => {
  const { workspace } = await requireWorkspace(event, "requester");
  const rows = await db
    .select()
    .from(schema.workspaceMembers)
    .where(eq(schema.workspaceMembers.workspaceId, workspace.id))
    .orderBy(asc(schema.workspaceMembers.joinedAt));
  const people = await loadPeople(rows.map(row => row.userId));

  return rows.flatMap((row) => {
    const person = people.get(row.userId);
    return person ? [{ ...person, role: row.role, joinedAt: row.joinedAt.toISOString() }] : [];
  });
});
