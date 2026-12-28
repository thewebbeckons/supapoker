import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import type { H3Event } from "h3";
import { db, schema } from "#server/db";
import type { Person, Workspace } from "#shared/types/planning";
import { effectiveWorkspaceRole, hasWorkspaceRole, type AccountRole, type WorkspaceRole } from "#shared/utils/planning";

export type WorkspaceRow = typeof schema.workspaces.$inferSelect;

/** The caller, or any user row. */
interface Viewer {
  id: string;
  role: AccountRole;
  deactivatedAt?: Date | null;
}

export interface WorkspaceContext {
  user: { id: string };
  workspace: WorkspaceRow;
  role: WorkspaceRole;
}

/** Every workspace the user can open, optionally narrowed to one slug. */
async function findAccessibleWorkspaces(user: Viewer, slug?: string) {
  if (user.deactivatedAt) return [];
  const rows = await db
    .select({ workspace: schema.workspaces, workspaceRole: schema.workspaceMembers.role })
    .from(schema.workspaces)
    .leftJoin(schema.workspaceMembers, and(
      eq(schema.workspaceMembers.workspaceId, schema.workspaces.id),
      eq(schema.workspaceMembers.userId, user.id),
    ))
    .where(slug ? eq(schema.workspaces.slug, slug) : undefined)
    .orderBy(asc(schema.workspaces.name));

  return rows.flatMap(({ workspace, workspaceRole }) => {
    const role = effectiveWorkspaceRole(user.role, workspaceRole);
    return role ? [{ workspace, role }] : [];
  });
}

/** The one access check for a workspace. Routes under `[workspace]` use `requireWorkspace(event)`. */
export async function requireWorkspaceFor(user: Viewer, slug: string, minimum: WorkspaceRole = "member") {
  const [access] = await findAccessibleWorkspaces(user, slug);
  if (!access) throw createError({ statusCode: 404, message: "Workspace not found." });
  if (!hasWorkspaceRole(access.role, minimum)) {
    throw createError({ statusCode: 403, message: "Your role can't do that in this workspace." });
  }
  return access;
}

/** Authorizes the caller against the `[workspace]` slug in the route. */
export async function requireWorkspace(event: H3Event, minimum: WorkspaceRole = "member"): Promise<WorkspaceContext> {
  const user = await requireAppUser(event);
  const slug = getRouterParam(event, "workspace");
  if (!slug) throw createError({ statusCode: 400, message: "Workspace is required." });
  return { user: { id: user.id }, ...await requireWorkspaceFor(user, slug, minimum) };
}

export async function listWorkspacesFor(user: Viewer): Promise<Workspace[]> {
  return (await findAccessibleWorkspaces(user)).map(row => mapWorkspace(row.workspace, row.role));
}

/** Client-safe workspace. Never spread the row: it holds the webhook secret. */
export function mapWorkspace(row: WorkspaceRow, role: WorkspaceRole): Workspace {
  return { id: row.id, name: row.name, slug: row.slug, itemPrefix: row.itemPrefix, role };
}

/** Everyone who can open the workspace, with their effective role. */
export async function listWorkspaceAccess(workspaceId: string, userId?: string) {
  const { user, workspaceMembers } = schema;
  const rows = await db
    .select({ userId: user.id, accountRole: user.role, workspaceRole: workspaceMembers.role })
    .from(user)
    .leftJoin(workspaceMembers, and(
      eq(workspaceMembers.workspaceId, workspaceId),
      eq(workspaceMembers.userId, user.id),
    ))
    .where(and(
      isNull(user.deactivatedAt),
      userId ? eq(user.id, userId) : undefined,
      or(eq(user.role, "admin"), eq(workspaceMembers.workspaceId, workspaceId)),
    ));

  return rows.flatMap((row) => {
    const role = effectiveWorkspaceRole(row.accountRole, row.workspaceRole);
    return role ? [{ userId: row.userId, role, isAccountAdmin: row.accountRole === "admin" }] : [];
  });
}

export async function requireWorkspaceMember(workspaceId: string, userId: string) {
  const [member] = await listWorkspaceAccess(workspaceId, userId);
  if (!member) throw createError({ statusCode: 400, message: "That person isn't in this workspace." });
  return member;
}

export async function requireProject(workspaceId: string, projectId: string) {
  const project = await db.query.projects.findFirst({
    where: and(eq(schema.projects.workspaceId, workspaceId), eq(schema.projects.id, projectId)),
  });
  if (!project) throw createError({ statusCode: 404, message: "Project not found." });
  return project;
}

/** Loads display details for many users at once, keyed by user id. */
export async function loadPeople(userIds: Iterable<string | null | undefined>): Promise<Map<string, Person>> {
  const ids = [...new Set([...userIds].filter((id): id is string => Boolean(id)))];
  const rows = (await Promise.all(chunk(ids, D1_MAX_BOUND_PARAMETERS - 10).map(part =>
    db
      .select({
        id: schema.user.id,
        fallbackName: schema.user.name,
        name: schema.profiles.name,
        avatarPath: schema.profiles.avatarPath,
        updatedAt: schema.profiles.updatedAt,
      })
      .from(schema.user)
      .leftJoin(schema.profiles, eq(schema.profiles.userId, schema.user.id))
      .where(inArray(schema.user.id, part))))).flat();

  return new Map(rows.map(row => [row.id, {
    id: row.id,
    name: row.name ?? row.fallbackName,
    avatar: avatarUrlFromPath(row.avatarPath, row.updatedAt),
  }]));
}
