import { eq } from "drizzle-orm";
import { db, schema } from "#server/db";

export default defineEventHandler(async event => {
  const { workspace } = await requireWorkspace(event, "admin");
  const secret = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
  setResponseHeader(event, "Cache-Control", "no-store");
  try {
    await db.update(schema.workspaces).set({ githubWebhookSecret: secret }).where(eq(schema.workspaces.id, workspace.id));
  } catch {
    throw createError({ statusCode: 500, message: "Could not save the webhook secret." });
  }
  return { secret };
});
