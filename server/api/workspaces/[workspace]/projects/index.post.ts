import { db, schema } from "#server/db";
import { z } from "zod";
import type { Project } from "#shared/types/planning";
import { PROJECT_HEALTHS, PROJECT_KINDS, PROJECT_STATUSES } from "#shared/utils/planning";

const createProjectSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(120, "Name must be at most 120 characters."),
  description: z.string().trim().max(10_000).nullable().optional(),
  kind: z.enum(PROJECT_KINDS).default("project"),
  status: z.enum(PROJECT_STATUSES).default("planned"),
  health: z.enum(PROJECT_HEALTHS).default("on_track"),
  leadUserId: z.string().trim().min(1).nullable().optional(),
  repoFullName: z.string().trim().max(300).nullable().optional(),
  productionUrl: z.string().trim().max(MAX_URL_LENGTH).nullable().optional(),
  techStack: z.array(z.string()).max(MAX_TECH_STACK_TAGS, `Use at most ${MAX_TECH_STACK_TAGS} tech stack tags.`).default([]),
  infrastructure: z.array(z.string()).max(MAX_INFRASTRUCTURE_TAGS, `Use at most ${MAX_INFRASTRUCTURE_TAGS} infrastructure tags.`).default([]),
  links: z.array(z.object({
    label: z.string(),
    url: z.string(),
  })).max(MAX_PROJECT_LINKS, `Add at most ${MAX_PROJECT_LINKS} links.`).default([]),
  targetDate: z.string().trim().nullable().optional(),
}).strict();

export default defineEventHandler(async (event): Promise<Project> => {
  const { workspace } = await requireWorkspace(event, "member");
  const body = await readValidatedBody(event, createProjectSchema.parse);

  const leadUserId = body.leadUserId || null;
  if (leadUserId) {
    await requireWorkspaceMember(workspace.id, leadUserId);
  }

  let repoFullName: string | null = null;
  if (body.repoFullName) {
    repoFullName = parseRepoFullName(body.repoFullName);
    if (!repoFullName) {
      throw createError({
        statusCode: 400,
        message: "Repository must be owner/name or a github.com repository URL.",
      });
    }
  }

  let productionUrl: string | null = null;
  if (body.productionUrl) {
    productionUrl = normalizeHttpUrl(body.productionUrl);
    if (!productionUrl) {
      throw createError({
        statusCode: 400,
        message: "Production URL must be an http or https URL.",
      });
    }
  }

  const techStack = normalizeTags(body.techStack, MAX_TECH_STACK_TAGS);
  if (!techStack.ok) {
    throw createError({ statusCode: 400, message: techStack.message });
  }

  const infrastructure = normalizeTags(body.infrastructure, MAX_INFRASTRUCTURE_TAGS);
  if (!infrastructure.ok) {
    throw createError({ statusCode: 400, message: infrastructure.message });
  }

  const links = normalizeProjectLinks(body.links, MAX_PROJECT_LINKS);
  if (!links.ok) {
    throw createError({ statusCode: 400, message: links.message });
  }

  let targetDate: string | null = null;
  if (body.targetDate) {
    if (!isValidIsoDate(body.targetDate)) {
      throw createError({ statusCode: 400, message: "Target date must be a valid YYYY-MM-DD date." });
    }
    targetDate = body.targetDate;
  }

  const now = new Date();
  const [created] = await db
    .insert(schema.projects)
    .values({
      id: crypto.randomUUID(),
      workspaceId: workspace.id,
      name: body.name,
      description: body.description || null,
      kind: body.kind,
      status: body.status,
      health: body.health,
      leadUserId,
      repoFullName,
      productionUrl,
      techStack: techStack.tags,
      infrastructure: infrastructure.tags,
      links: links.links,
      targetDate,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  const people = await loadPeople([created!.leadUserId]);
  setResponseStatus(event, 201);
  return mapProjectRow(created!, people);
});
