import { and, eq, like, lt, or, sql } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";

const limit = 1024 * 1024;
export default defineEventHandler(async event => {
  const workspaceId = getRouterParam(event, "workspaceId")!;
  const tooLarge = () => createError({ statusCode: 413 });
  if (Number(getHeader(event, "content-length")) > limit) throw tooLarge();
  const reader = getRequestWebStream(event)?.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) throw tooLarge();
    chunks.push(value);
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.length;
  }
  const workspace = await db.query.workspaces.findFirst({ where: eq(schema.workspaces.id, workspaceId) });
  const valid = await verifyGithub(workspace?.githubWebhookSecret ?? null, body, getHeader(event, "x-hub-signature-256"));
  if (!valid || !workspace) throw createError({ statusCode: 401, message: "Invalid signature." });
  if (getHeader(event, "content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json")
    throw createError({ statusCode: 415 });
  const delivery = z.string().regex(/^[\w-]{1,128}$/).safeParse(getHeader(event, "x-github-delivery"));
  const kind = z.string().regex(/^[a-z_]{1,80}$/).safeParse(getHeader(event, "x-github-event"));
  if (!delivery.success || !kind.success) throw createError({ statusCode: 400 });
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch {
    throw createError({ statusCode: 400, message: "Invalid JSON." });
  }
  const deliveries = schema.githubDeliveries;
  const id = workspaceId + ":" + delivery.data;
  // A short lease also permits redelivery after an interrupted Worker. Keep the
  // transition marker until all updateWorkItem calls have completed.
  const own = and(eq(deliveries.id, id), eq(deliveries.workspaceId, workspaceId));
  const [claimed] = await db.insert(deliveries).values({ id, workspaceId, event: "processing:received" })
    .onConflictDoUpdate({
      target: deliveries.id,
      set: { createdAt: new Date(), event: sql`replace(event, 'retry', 'processing')` },
      setWhere: and(own, or(like(deliveries.event, "retry:%"),
        and(like(deliveries.event, "processing:%"), lt(deliveries.createdAt, new Date(Date.now() - 60000))))),
    }).returning();
  if (claimed) {
    try {
      await processGithub(workspace, kind.data, payload, id, claimed.event === "processing:transition");
      await db.update(deliveries).set({ event: kind.data }).where(own);
    } catch (error) {
      await db.update(deliveries).set({ event: sql`replace(event, 'processing', 'retry')` }).where(own);
      // Drizzle errors can contain bound parameters.
      throw createError({ statusCode: isError(error) ? error.statusCode : 500, message: "GitHub delivery failed." });
    }
  }
  return sendNoContent(event);
});
