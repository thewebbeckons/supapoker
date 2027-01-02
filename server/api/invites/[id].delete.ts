import { eq } from "drizzle-orm";
import { db, schema } from "#server/db";

export default defineEventHandler(async (event) => {
  await requireAdmin(event);
  await db.delete(schema.invites).where(eq(schema.invites.id, getRouterParam(event, "id")!));
  return { ok: true };
});
