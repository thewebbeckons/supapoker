import { and, eq } from "drizzle-orm";
import { db, schema } from "#server/db";

/** Deletes a time entry. Members can delete their own; admins and owners can delete anyone's. */
export default defineEventHandler(async (event) => {
  const { user, workspace, role } = await requireWorkspace(event, "member");
  const entryId = getRouterParam(event, "entryId") ?? "";
  const entry = await requireTimeEntryInWorkspace(workspace.id, entryId);
  assertCanModifyTimeEntry(entry, user.id, role, "delete");

  const [deleted] = await db
    .delete(schema.timeEntries)
    .where(and(
      eq(schema.timeEntries.workspaceId, workspace.id),
      eq(schema.timeEntries.id, entry.id),
    ))
    .returning({ id: schema.timeEntries.id });

  if (!deleted) {
    throw createError({ statusCode: 404, message: "Time entry not found." });
  }

  return { deletedId: deleted.id };
});
