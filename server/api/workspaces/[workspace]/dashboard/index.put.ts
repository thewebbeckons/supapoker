import { eq } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import { DASHBOARD_FIELDS, type DashboardConfig } from "#shared/types/planning";

const saveDashboardSchema = z.object({
  projectIds: z.array(z.string().min(1)).max(200),
  fields: z.array(z.enum(DASHBOARD_FIELDS)).max(DASHBOARD_FIELDS.length),
  layout: z.enum(["grid", "list"]),
}).strict();

export default defineEventHandler(async (event): Promise<{ config: DashboardConfig }> => {
  const { user, workspace } = await requireWorkspace(event, "member");
  const body = await readValidatedBody(event, saveDashboardSchema.parse);

  const projectRows = await db
    .select({ id: schema.projects.id })
    .from(schema.projects)
    .where(eq(schema.projects.workspaceId, workspace.id));

  const existingIds = new Set(projectRows.map(row => row.id));
  const cleaned = sanitizeDashboardConfig(body, existingIds);
  const now = new Date();

  await db
    .insert(schema.dashboards)
    .values({
      workspaceId: workspace.id,
      userId: user.id,
      config: cleaned,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [schema.dashboards.workspaceId, schema.dashboards.userId],
      set: {
        config: cleaned,
        updatedAt: now,
      },
    });

  return { config: cleaned };
});
