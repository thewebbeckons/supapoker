import { and, eq } from "drizzle-orm";
import { db, schema } from "#server/db";

export default defineEventHandler(async (event) => {
  const { user, workspace } = await requireWorkspace(event, "member");
  const projectId = getRouterParam(event, "projectId") ?? "";
  const updateId = getRouterParam(event, "updateId") ?? "";
  const project = await requireProject(workspace.id, projectId);

  const existing = await db.query.projectUpdates.findFirst({
    where: and(
      eq(schema.projectUpdates.id, updateId),
      eq(schema.projectUpdates.projectId, project.id),
    ),
  });

  if (!existing) {
    throw createError({ statusCode: 404, message: "Project update not found." });
  }

  if (existing.authorUserId !== user.id) {
    throw createError({ statusCode: 403, message: "You can only delete your own updates." });
  }

  await db
    .delete(schema.projectUpdates)
    .where(and(
      eq(schema.projectUpdates.id, existing.id),
      eq(schema.projectUpdates.projectId, project.id),
      eq(schema.projectUpdates.authorUserId, user.id),
    ));

  return { deleted: true, id: existing.id };
});
