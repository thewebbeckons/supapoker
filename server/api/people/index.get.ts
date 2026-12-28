import { asc, eq, gt } from "drizzle-orm";
import { db, schema } from "#server/db";
import type { Account, Invite } from "#shared/types/planning";
import { effectiveWorkspaceRole } from "#shared/utils/planning";

/** Everyone with an account, plus invites nobody has used yet. */
export default defineEventHandler(async (event): Promise<{ people: Account[]; invites: Invite[] }> => {
  await requireAdmin(event);
  const { user, workspaces, workspaceMembers, invites } = schema;

  const [accounts, spaces, access, pending] = await Promise.all([
    db.select().from(user),
    db.select({ id: workspaces.id, name: workspaces.name }).from(workspaces).orderBy(asc(workspaces.name)),
    db.select().from(workspaceMembers).innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId)),
    db.select().from(invites).where(gt(invites.expiresAt, new Date())).orderBy(asc(invites.email)),
  ]);
  const profiles = await loadPeople(accounts.map(row => row.id));
  const roles = new Map(access.map(({ workspace_members: row }) => [`${row.userId}:${row.workspaceId}`, row.role]));

  return {
    people: accounts
      .map(row => ({
        id: row.id,
        name: profiles.get(row.id)?.name ?? row.name,
        avatar: profiles.get(row.id)?.avatar ?? null,
        email: row.email,
        role: row.role,
        active: !row.deactivatedAt,
        joinedAt: row.createdAt.toISOString(),
        workspaces: spaces.flatMap((space) => {
          const role = effectiveWorkspaceRole(row.role, roles.get(`${row.id}:${space.id}`) ?? null);
          return role ? [{ workspaceId: space.id, name: space.name, role }] : [];
        }),
      }))
      .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)),
    invites: pending.map(row => ({
      id: row.id,
      email: row.email,
      role: row.role,
      workspaces: row.workspaces.filter(entry => spaces.some(space => space.id === entry.workspaceId)),
      expiresAt: row.expiresAt.toISOString(),
    })),
  };
});
