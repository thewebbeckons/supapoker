import { db, schema } from "hub:db";
import { z } from "zod";
import { WORKSPACE_ROLES } from "#shared/utils/planning";
import { canInvite } from "../../../../../app/components/workspace/roles";

export default defineEventHandler(async (event) => {
  const { workspace, user } = await requireWorkspace(event, "admin");
  const { role } = await readValidatedBody(event, z.object({ role: z.enum(WORKSPACE_ROLES).refine(canInvite) }).parse);
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex");
  const tokenHash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))).toString("hex");
  const id = crypto.randomUUID();
  await db.insert(schema.workspaceInvites).values({
    id, workspaceId: workspace.id, createdByUserId: user.id, tokenHash, role,
    expiresAt: new Date(Date.now() + 7 * 86400000),
  });
  setHeader(event, "Cache-Control", "no-store");
  return { id, token };
});
