import { eq, and, gt } from "drizzle-orm";
import { db, schema } from "hub:db";
import { effectiveWorkspaceRole } from "#shared/utils/planning";
export default defineEventHandler(async (event) => {
  const { organization, role, user } = await requireOrganization(event);
  const { organizationMembers: m, user: u, workspaces: w, workspaceMembers: a, organizationInvites: i } = schema;
  const admin = role !== "member";
  const id = organization.id;
  const [members, spaces, access, invites] = await Promise.all([
    db
      .select({ id: m.userId, role: m.role, joined: m.joinedAt, email: u.email })
      .from(m)
      .innerJoin(u, eq(u.id, m.userId))
      .where(eq(m.organizationId, id)),
    db.select({ id: w.id, name: w.name, slug: w.slug }).from(w).where(eq(w.organizationId, id)),
    db
      .select({ id: a.userId, workspaceId: w.id, role: a.role })
      .from(a)
      .innerJoin(w, eq(w.id, a.workspaceId))
      .where(eq(w.organizationId, id)),
    admin
      ? db
          .select({ id: i.id, email: i.email, role: i.role, workspaces: i.workspaces, expiresAt: i.expiresAt })
          .from(i)
          .where(and(eq(i.organizationId, id), gt(i.expiresAt, new Date())))
      : [],
  ]);
  const people = await loadPeople(members.map((x) => x.id));
  const visible = spaces.filter((s) => admin || access.some((x) => x.id === user.id && x.workspaceId === s.id));
  return {
    name: organization.name,
    role,
    spaces: visible,
    invites: invites.map((invite) => ({
      ...invite,
      workspaces: invite.workspaces.filter((entry) => spaces.some((space) => space.id === entry.workspaceId)),
    })),
    members: members.map((row) => {
      const person = people.get(row.id);
      return {
        id: row.id,
        name:
          !admin && person?.name.toLowerCase() === row.email.toLowerCase() ? "Member" : (person?.name ?? "Member"),
        avatar: person?.avatar,
        role: row.role,
        email: admin ? row.email : undefined,
        joinedAt: row.joined.toISOString(),
        workspaces: !admin
          ? []
          : visible.flatMap((s) => {
              const role = effectiveWorkspaceRole(
                row.role,
                access.find((x) => x.id === row.id && x.workspaceId === s.id)?.role ?? null,
              );
              return role ? [{ id: s.id, name: s.name, role }] : [];
            }),
      };
    }),
  };
});
