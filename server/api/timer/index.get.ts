import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "hub:db";

/** Returns the caller's currently running timer across all workspaces, if any. */
export default defineEventHandler(async (event) => {
  const user = await requireRegisteredAppUser(event);
  const row = await db.query.timeEntries.findFirst({
    where: and(
      eq(schema.timeEntries.userId, user.id),
      isNull(schema.timeEntries.durationSeconds),
    ),
  });

  if (!row) {
    return { timer: null };
  }

  return { timer: await mapEntryWithWorkspace(row) };
});
