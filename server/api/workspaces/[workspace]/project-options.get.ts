import { and, asc, eq, isNull } from "drizzle-orm";
import { db, schema } from "#server/db";
import type { ProjectRef } from "#shared/types/planning";

/** Unarchived projects and assets for pickers. Requesters need it to file work. */
export default defineEventHandler(async (event): Promise<ProjectRef[]> => {
  const { workspace } = await requireWorkspace(event, "requester");
  return db
    .select({ id: schema.projects.id, name: schema.projects.name, kind: schema.projects.kind })
    .from(schema.projects)
    .where(and(eq(schema.projects.workspaceId, workspace.id), isNull(schema.projects.archivedAt)))
    .orderBy(asc(schema.projects.name));
});
