import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "hub:db";
import { z } from "zod";

const stopTimerSchema = z.object({
  id: z.string().trim().min(1).optional(),
}).strict();

/** Stops the caller's running timer and computes duration on the server. */
export default defineEventHandler(async (event) => {
  const user = await requireRegisteredAppUser(event);
  const rawBody = await readBody(event).catch(() => undefined);
  const parsed = stopTimerSchema.safeParse(rawBody ?? {});
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      message: parsed.error.issues[0]?.message ?? "Invalid request body.",
    });
  }

  let row;
  if (parsed.data.id) {
    row = await db.query.timeEntries.findFirst({
      where: eq(schema.timeEntries.id, parsed.data.id),
    });
    if (!row) {
      throw createError({ statusCode: 404, message: "Timer not found." });
    }
    if (row.userId !== user.id) {
      throw createError({ statusCode: 403, message: "You can't stop someone else's timer." });
    }
    if (row.durationSeconds !== null) {
      throw createError({ statusCode: 409, message: "That timer is already stopped." });
    }
  } else {
    row = await db.query.timeEntries.findFirst({
      where: and(
        eq(schema.timeEntries.userId, user.id),
        isNull(schema.timeEntries.durationSeconds),
      ),
    });
    if (!row) {
      throw createError({ statusCode: 404, message: "No timer is running." });
    }
  }

  const updated = await stopRunningEntryRow(row, user.id);
  const entry = await mapEntryWithWorkspace(updated);
  return { entry };
});
