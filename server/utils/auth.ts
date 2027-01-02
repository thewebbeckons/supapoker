import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import { getRequestURL, toWebRequest, type H3Event } from "h3";
import { db, schema } from "#server/db";
import type { AccountRole } from "#shared/utils/planning";

/**
 * Accounts only come from an invite or the deploy-time admin, so Better Auth's
 * own sign-up stays off. Nothing sends email: admins pass on links themselves.
 */
export function createAuth(event: H3Event) {
  const { origin } = getRequestURL(event);
  const secret = getCloudflareEnv(event).BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw createError({
      statusCode: 500,
      message: "BETTER_AUTH_SECRET is missing or shorter than 32 characters. Set it in this Worker's settings.",
    });
  }

  return betterAuth({
    baseURL: `${origin}/api/auth`,
    trustedOrigins: [origin],
    secret,
    database: drizzleAdapter(db, { provider: "sqlite", schema }),
    user: {
      additionalFields: {
        role: { type: "string", required: false, input: false },
        deactivatedAt: { type: "date", required: false, input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      revokeSessionsOnPasswordReset: true,
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const account = await db.query.user.findFirst({ where: eq(schema.user.id, session.userId) });
            if (!account || account.deactivatedAt) {
              throw new APIError("FORBIDDEN", { message: "This account has been turned off. Ask an admin to turn it back on." });
            }
          },
        },
      },
    },
    // The default "memory" store is per-isolate on Workers, so it barely
    // constrains a distributed caller. D1 gives every isolate one shared window.
    rateLimit: { enabled: true, storage: "database" },
    advanced: {
      // Set by Cloudflare's edge and single-valued, unlike x-forwarded-for.
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
  });
}

export async function getAppSession(event: H3Event) {
  const session = await createAuth(event).api.getSession({ headers: toWebRequest(event).headers });
  return session && !session.user.deactivatedAt ? session : null;
}

export async function requireAppUser(event: H3Event) {
  const session = await getAppSession(event);
  if (!session) throw createError({ statusCode: 401, message: "Authentication required." });
  return { ...session.user, role: session.user.role as AccountRole };
}

/** For managing people, workspaces, and installation settings. */
export async function requireAdmin(event: H3Event) {
  const user = await requireAppUser(event);
  if (user.role !== "admin") throw createError({ statusCode: 403, message: "Only admins can do that." });
  return user;
}
