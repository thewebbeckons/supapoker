import { and, eq } from "drizzle-orm";
import { db, schema } from "#server/db";
import type { Sprint } from "#shared/types/planning";
import { isUniqueConstraintError } from "../-helpers";

export default defineEventHandler(async (event): Promise<Sprint> => {
  const { workspace } = await requireWorkspace(event);
  const sprintId = getRouterParam(event, "sprintId") ?? "";

  const sprint = await db.query.sprints.findFirst({
    where: and(eq(schema.sprints.workspaceId, workspace.id), eq(schema.sprints.id, sprintId)),
  });
  if (!sprint) {
    throw createError({ statusCode: 404, message: "Sprint not found." });
  }
  if (sprint.status === "active") {
    throw createError({ statusCode: 409, message: "That sprint is already active." });
  }
  if (sprint.status === "completed") {
    throw createError({ statusCode: 409, message: "Completed sprints can't be started again." });
  }

  let updated: typeof schema.sprints.$inferSelect | undefined;
  try {
    const rows = await db
      .update(schema.sprints)
      .set({
        status: "active",
        updatedAt: new Date(),
      })
      .where(and(
        eq(schema.sprints.id, sprint.id),
        eq(schema.sprints.workspaceId, workspace.id),
        eq(schema.sprints.status, "planned"),
      ))
      .returning();
    updated = rows[0];
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw createError({
        statusCode: 409,
        message: "Another sprint is already active. Complete it before starting a new one.",
        data: { code: "ACTIVE_SPRINT_EXISTS" },
      });
    }
    throw error;
  }

  if (!updated) {
    throw createError({ statusCode: 409, message: "Only planned sprints can be started." });
  }

  return mapSprint(updated);
});
