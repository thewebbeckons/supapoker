import type { WorkspaceMember } from "#shared/types/planning";

/** Everyone who can work in the workspace, including organization admins. */
export default defineEventHandler(async (event): Promise<WorkspaceMember[]> => {
  const { workspace } = await requireWorkspace(event);
  const rows = await listWorkspaceAccess(workspace.id);
  const people = await loadPeople(rows.map(row => row.userId));

  return rows
    .flatMap((row) => {
      const person = people.get(row.userId);
      return person ? [{ ...person, role: row.role, joinedAt: row.joinedAt.toISOString() }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
});
