import { and, desc, eq, gt } from "drizzle-orm";
import { db, schema } from "hub:db";

export default defineEventHandler(async (event) => {
  const { workspace } = await requireWorkspace(event, "admin");
  const i = schema.workspaceInvites;
  const rows = await db.select({ id: i.id, role: i.role, creator: i.createdByUserId, expiresAt: i.expiresAt })
    .from(i).where(and(eq(i.workspaceId, workspace.id), gt(i.expiresAt, new Date()))).orderBy(desc(i.expiresAt));
  const people = await loadPeople(rows.map(row => row.creator));
  return rows.map(row => ({
    ...row, creator: people.get(row.creator ?? "")?.name ?? "Former user", expiresAt: row.expiresAt.toISOString(),
  }));
});
