import { and, eq, inArray } from "drizzle-orm";
import type { H3Event } from "h3";
import { db, schema } from "hub:db";
import type { Person, Workspace } from "#shared/types/planning";
import { hasWorkspaceRole, type WorkspaceRole } from "#shared/utils/planning";

export type WorkspaceRow = typeof schema.workspaces.$inferSelect;

export interface WorkspaceContext {
  user: { id: string };
  workspace: WorkspaceRow;
  role: WorkspaceRole;
}

/**
 * Authorizes the caller against the `[workspace]` slug in the route. Every
 * workspace API starts here. Non-members get a 404 so slugs can't be probed.
 */
export async function requireWorkspace(event: H3Event, minimum: WorkspaceRole = "member"): Promise<WorkspaceContext> {
  const user = await requireRegisteredAppUser(event);
  const slug = getRouterParam(event, "workspace");
  if (!slug) throw createError({ statusCode: 400, message: "Workspace is required." });

  const [row] = await db
    .select({ workspace: schema.workspaces, role: schema.workspaceMembers.role })
    .from(schema.workspaces)
    .innerJoin(schema.workspaceMembers, and(
      eq(schema.workspaceMembers.workspaceId, schema.workspaces.id),
      eq(schema.workspaceMembers.userId, user.id),
    ))
    .where(eq(schema.workspaces.slug, slug))
    .limit(1);

  if (!row) throw createError({ statusCode: 404, message: "Workspace not found." });
  if (!hasWorkspaceRole(row.role, minimum)) {
    throw createError({ statusCode: 403, message: "Your role can't do that in this workspace." });
  }

  return { user: { id: user.id }, workspace: row.workspace, role: row.role };
}

/** Client-safe workspace. Never spread the row: it holds the webhook secret. */
export function mapWorkspace(row: WorkspaceRow, role: WorkspaceRole): Workspace {
  return { id: row.id, name: row.name, slug: row.slug, itemPrefix: row.itemPrefix, role };
}

export async function requireWorkspaceMember(workspaceId: string, userId: string) {
  const member = await db.query.workspaceMembers.findFirst({
    where: and(
      eq(schema.workspaceMembers.workspaceId, workspaceId),
      eq(schema.workspaceMembers.userId, userId),
    ),
  });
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
