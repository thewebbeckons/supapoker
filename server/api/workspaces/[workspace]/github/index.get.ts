import { eq, max } from "drizzle-orm";
import { db, schema } from "#server/db";

export default defineEventHandler(async event => {
  const { workspace } = await requireWorkspace(event, "admin");
  const [row] = await db.select({ last: max(schema.githubDeliveries.createdAt) })
    .from(schema.githubDeliveries).where(eq(schema.githubDeliveries.workspaceId, workspace.id));
  return { configured: Boolean(workspace.githubWebhookSecret), lastDelivery: row?.last?.toISOString() ?? null };
});
