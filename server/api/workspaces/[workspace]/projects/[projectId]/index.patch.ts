import { and, eq } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import type { Project } from "#shared/types/planning";
import { PROJECT_HEALTHS, PROJECT_KINDS, PROJECT_STATUSES } from "#shared/utils/planning";

const updateProjectSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(120, "Name must be at most 120 characters."),
  description: z.string().trim().max(10_000).nullable(),
  kind: z.enum(PROJECT_KINDS),
  status: z.enum(PROJECT_STATUSES),
  health: z.enum(PROJECT_HEALTHS),
  leadUserId: z.string().trim().min(1).nullable(),
  repoFullName: z.string().trim().max(300).nullable(),
  productionUrl: z.string().trim().max(MAX_URL_LENGTH).nullable(),
  techStack: z.array(z.string()).max(MAX_TECH_STACK_TAGS, `Use at most ${MAX_TECH_STACK_TAGS} tech stack tags.`),
  infrastructure: z.array(z.string()).max(MAX_INFRASTRUCTURE_TAGS, `Use at most ${MAX_INFRASTRUCTURE_TAGS} infrastructure tags.`),
  links: z.array(z.object({
    label: z.string(),
    url: z.string(),
  })).max(MAX_PROJECT_LINKS, `Add at most ${MAX_PROJECT_LINKS} links.`),
  targetDate: z.string().trim().nullable(),
}).partial().strict().refine(value => Object.keys(value).length > 0, "Nothing to update.");

export default defineEventHandler(async (event): Promise<Project> => {
  const { workspace } = await requireWorkspace(event, "member");
  const projectId = getRouterParam(event, "projectId") ?? "";
  const existing = await requireProject(workspace.id, projectId);
  const body = await readValidatedBody(event, updateProjectSchema.parse);

  const patch: Partial<typeof schema.projects.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (body.name !== undefined) patch.name = body.name;
  if (body.description !== undefined) patch.description = body.description || null;
  if (body.kind !== undefined) patch.kind = body.kind;
  if (body.status !== undefined) patch.status = body.status;
  if (body.health !== undefined) patch.health = body.health;

  if (body.leadUserId !== undefined) {
    if (body.leadUserId) {
      await requireWorkspaceMember(workspace.id, body.leadUserId);
      patch.leadUserId = body.leadUserId;
    } else {
      patch.leadUserId = null;
    }
  }

  if (body.repoFullName !== undefined) {
    if (!body.repoFullName) {
      patch.repoFullName = null;
    } else {
      const parsed = parseRepoFullName(body.repoFullName);
      if (!parsed) {
        throw createError({
          statusCode: 400,
          message: "Repository must be owner/name or a github.com repository URL.",
        });
      }
      patch.repoFullName = parsed;
    }
  }

  if (body.productionUrl !== undefined) {
    if (!body.productionUrl) {
      patch.productionUrl = null;
    } else {
      const normalized = normalizeHttpUrl(body.productionUrl);
      if (!normalized) {
        throw createError({
          statusCode: 400,
          message: "Production URL must be an http or https URL.",
        });
      }
      patch.productionUrl = normalized;
    }
  }

  if (body.techStack !== undefined) {
    const normalized = normalizeTags(body.techStack, MAX_TECH_STACK_TAGS);
    if (!normalized.ok) {
      throw createError({ statusCode: 400, message: normalized.message });
    }
    patch.techStack = normalized.tags;
  }

  if (body.infrastructure !== undefined) {
    const normalized = normalizeTags(body.infrastructure, MAX_INFRASTRUCTURE_TAGS);
    if (!normalized.ok) {
      throw createError({ statusCode: 400, message: normalized.message });
    }
    patch.infrastructure = normalized.tags;
  }

  if (body.links !== undefined) {
    const normalized = normalizeProjectLinks(body.links, MAX_PROJECT_LINKS);
    if (!normalized.ok) {
      throw createError({ statusCode: 400, message: normalized.message });
    }
    patch.links = normalized.links;
  }

  if (body.targetDate !== undefined) {
    if (!body.targetDate) {
      patch.targetDate = null;
    } else {
      if (!isValidIsoDate(body.targetDate)) {
        throw createError({ statusCode: 400, message: "Target date must be a valid YYYY-MM-DD date." });
      }
      patch.targetDate = body.targetDate;
    }
  }

  const [updated] = await db
    .update(schema.projects)
    .set(patch)
    .where(and(eq(schema.projects.id, existing.id), eq(schema.projects.workspaceId, workspace.id)))
    .returning();

  if (!updated) throw createError({ statusCode: 404, message: "Project not found." });

  const people = await loadPeople([updated.leadUserId]);
  return mapProjectRow(updated, people);
});
