import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "hub:db";
import { z } from "zod";

const discardTimerSchema = z.object({
  id: z.string().trim().min(1).optional(),
}).strict();

/** Discards the caller's running timer without saving an entry. */
export default defineEventHandler(async (event) => {
  const user = await requireRegisteredAppUser(event);
  const rawBody = await readBody(event).catch(() => undefined);
  const parsed = discardTimerSchema.safeParse(rawBody ?? {});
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
      throw createError({ statusCode: 403, message: "You can't discard someone else's timer." });
    }
    if (row.durationSeconds !== null) {
      throw createError({ statusCode: 409, message: "Only a running timer can be discarded." });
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

  const [deleted] = await db
    .delete(schema.timeEntries)
    .where(and(
      eq(schema.timeEntries.id, row.id),
      eq(schema.timeEntries.userId, user.id),
      isNull(schema.timeEntries.durationSeconds),
    ))
    .returning({ id: schema.timeEntries.id });

  if (!deleted) {
    throw createError({ statusCode: 409, message: "That timer is no longer running." });
  }

  return { discardedId: deleted.id };
});
