import { db, schema } from "#server/db";
import { z } from "zod";

const comment = z.object({ body: z.string().trim().min(1).max(5000) }).strict();

export default defineEventHandler(async event => {
  const { workspace, user } = await requireWorkspace(event);
  const item = await requireWorkItem(workspace.id, getRouterParam(event, "itemId") ?? "");
  const { body } = await readValidatedBody(event, comment.parse);
  await db.insert(schema.workItemActivity).values({
    id: crypto.randomUUID(), workItemId: item.id, actorUserId: user.id, kind: "comment", body,
  });
  setResponseStatus(event, 201);
  return { ok: true };
});
