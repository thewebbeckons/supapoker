import { db } from "#server/db";
import { z } from "zod";

/** Public. The token travels in the body to stay out of request logs. */
export default defineEventHandler(async (event) => {
  const { token } = await readValidatedBody(event, z.object({ token: z.string().max(100) }).parse);
  const invite = await db.query.invites.findFirst({ where: await inviteForToken(token) });
  if (!invite) throw inviteGoneError();
  return { email: invite.email, organizationName: (await getSettings())?.organizationName ?? null };
});
