import { and, asc, eq, inArray, or } from "drizzle-orm";
import type { H3Event } from "h3";
import { db, schema } from "hub:db";
import type { OrganizationRef, Person, Workspace } from "#shared/types/planning";
import {
  effectiveWorkspaceRole,
  hasOrganizationRole,
  hasWorkspaceRole,
  slugify,
  type OrganizationRole,
  type WorkspaceRole,
} from "#shared/utils/planning";

export type WorkspaceRow = typeof schema.workspaces.$inferSelect;
export type OrganizationRow = typeof schema.organizations.$inferSelect;

export interface OrganizationContext {
  user: { id: string };
  organization: OrganizationRow;
  role: OrganizationRole;
}

export interface WorkspaceContext {
  user: { id: string };
  workspace: WorkspaceRow;
  role: WorkspaceRole;
}

/**
 * Authorizes the caller against the `[organization]` slug in the route.
 * Non-members get a 404 so slugs can't be probed.
 */
export async function requireOrganization(event: H3Event, minimum: OrganizationRole = "member"): Promise<OrganizationContext> {
  const user = await requireAppUser(event);
  const slug = getRouterParam(event, "organization");
  if (!slug) throw createError({ statusCode: 400, message: "Organization is required." });

  const [row] = await db
    .select({ organization: schema.organizations, role: schema.organizationMembers.role })
    .from(schema.organizations)
    .innerJoin(schema.organizationMembers, and(
      eq(schema.organizationMembers.organizationId, schema.organizations.id),
      eq(schema.organizationMembers.userId, user.id),
    ))
    .where(eq(schema.organizations.slug, slug))
    .limit(1);

  if (!row) throw createError({ statusCode: 404, message: "Organization not found." });
  if (!hasOrganizationRole(row.role, minimum)) {
    throw createError({ statusCode: 403, message: "Your role can't do that in this organization." });
  }
  return { user: { id: user.id }, organization: row.organization, role: row.role };
}

/** Every workspace the user can open, optionally narrowed to one slug. */
async function findAccessibleWorkspaces(userId: string, slug?: string) {
  const rows = await db
    .select({
      workspace: schema.workspaces,
      organization: { id: schema.organizations.id, name: schema.organizations.name, slug: schema.organizations.slug },
      organizationRole: schema.organizationMembers.role,
      workspaceRole: schema.workspaceMembers.role,
    })
    .from(schema.organizationMembers)
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.organizationMembers.organizationId))
    .innerJoin(schema.workspaces, eq(schema.workspaces.organizationId, schema.organizations.id))
    .leftJoin(schema.workspaceMembers, and(
      eq(schema.workspaceMembers.workspaceId, schema.workspaces.id),
      eq(schema.workspaceMembers.userId, userId),
    ))
    .where(and(
      eq(schema.organizationMembers.userId, userId),
      slug ? eq(schema.workspaces.slug, slug) : undefined,
    ))
    .orderBy(asc(schema.organizations.name), asc(schema.workspaces.name));

  return rows.flatMap(({ workspace, organization, organizationRole, workspaceRole }) => {
    const role = effectiveWorkspaceRole(organizationRole, workspaceRole);
    return role ? [{ workspace, organization, role }] : [];
  });
}

/**
 * The one access check for a workspace. It always depends on current
 * organization membership, so leaving an organization ends access to all its
 * workspaces. Routes under `[workspace]` use `requireWorkspace(event)`.
 */
export async function requireWorkspaceFor(userId: string, slug: string, minimum: WorkspaceRole = "member") {
  const [access] = await findAccessibleWorkspaces(userId, slug);
  if (!access) throw createError({ statusCode: 404, message: "Workspace not found." });
  if (!hasWorkspaceRole(access.role, minimum)) {
    throw createError({ statusCode: 403, message: "Your role can't do that in this workspace." });
  }
  return { workspace: access.workspace, role: access.role };
}

/** Authorizes the caller against the `[workspace]` slug in the route. */
export async function requireWorkspace(event: H3Event, minimum: WorkspaceRole = "member"): Promise<WorkspaceContext> {
  const user = await requireAppUser(event);
  const slug = getRouterParam(event, "workspace");
  if (!slug) throw createError({ statusCode: 400, message: "Workspace is required." });
  return { user: { id: user.id }, ...await requireWorkspaceFor(user.id, slug, minimum) };
}

export async function listWorkspacesFor(userId: string): Promise<Workspace[]> {
  const rows = await findAccessibleWorkspaces(userId);
  return rows.map(row => mapWorkspace(row.workspace, row.organization, row.role));
}

/** The id suffix keeps slugs unique without revealing which names are taken. */
export function uniqueSlug(name: string, id: string, fallback: string) {
  return `${slugify(name) || fallback}-${id.slice(0, 6)}`;
}

/** Client-safe workspace. Never spread the row: it holds the webhook secret. */
export function mapWorkspace(row: WorkspaceRow, organization: OrganizationRef, role: WorkspaceRole): Workspace {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    itemPrefix: row.itemPrefix,
    organization: { id: organization.id, name: organization.name, slug: organization.slug },
    role,
  };
}

/** Everyone who can open the workspace, with their effective role. */
export async function listWorkspaceAccess(workspaceId: string, userId?: string) {
  const rows = await db
    .select({
      userId: schema.organizationMembers.userId,
      organizationRole: schema.organizationMembers.role,
      workspaceRole: schema.workspaceMembers.role,
      organizationJoinedAt: schema.organizationMembers.joinedAt,
      workspaceJoinedAt: schema.workspaceMembers.joinedAt,
    })
    .from(schema.workspaces)
    .innerJoin(schema.organizationMembers, eq(schema.organizationMembers.organizationId, schema.workspaces.organizationId))
    .leftJoin(schema.workspaceMembers, and(
      eq(schema.workspaceMembers.workspaceId, schema.workspaces.id),
      eq(schema.workspaceMembers.userId, schema.organizationMembers.userId),
    ))
    .where(and(
      eq(schema.workspaces.id, workspaceId),
      userId ? eq(schema.organizationMembers.userId, userId) : undefined,
      or(
        inArray(schema.organizationMembers.role, ["owner", "admin"]),
        eq(schema.workspaceMembers.workspaceId, schema.workspaces.id),
      ),
    ));

  return rows.flatMap((row) => {
    const role = effectiveWorkspaceRole(row.organizationRole, row.workspaceRole);
    return role ? [{ userId: row.userId, role, joinedAt: row.workspaceJoinedAt ?? row.organizationJoinedAt }] : [];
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
