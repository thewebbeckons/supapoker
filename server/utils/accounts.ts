import { count, eq } from "drizzle-orm";
import type { H3Event } from "h3";
import { db, schema } from "#server/db";
import type { AccountRole } from "#shared/utils/planning";

export const MIN_PASSWORD_LENGTH = 8;

/** Hashes with Better Auth's own algorithm, so its sign-in can verify it. */
export async function hashPassword(event: H3Event, password: string) {
  const { password: passwords } = await createAuth(event).$context;
  return passwords.hash(password);
}

/** Batch statements that create an account with a password. */
export function createAccountStatements(input: { id: string; name: string; email: string; role: AccountRole; passwordHash: string }) {
  const { id, name, email, role } = input;
  return [
    db.insert(schema.user).values({ id, name, email, role, emailVerified: true }),
    db.insert(schema.profiles).values({ userId: id, name }),
    setPasswordStatement(id, input.passwordHash),
  ] as const;
}

function setPasswordStatement(userId: string, passwordHash: string) {
  return db
    .insert(schema.account)
    .values({ id: crypto.randomUUID(), accountId: userId, providerId: "credential", userId, password: passwordHash })
    .onConflictDoUpdate({
      target: [schema.account.providerId, schema.account.accountId],
      set: { password: passwordHash, updatedAt: new Date() },
    });
}

export async function getSettings() {
  return db.query.settings.findFirst({ where: eq(schema.settings.id, 1) });
}

export function saveSettingsStatement(values: Partial<Omit<typeof schema.settings.$inferInsert, "id">>) {
  const set = { ...values, updatedAt: new Date() };
  return db.insert(schema.settings).values({ id: 1, ...set }).onConflictDoUpdate({ target: schema.settings.id, set });
}

/**
 * Sets up the admin chosen while deploying. Runs after a failed sign-in, and
 * only when the submitted credentials are exactly ADMIN_EMAIL and
 * ADMIN_PASSWORD. Each pair of values is applied once, so changing them in
 * Cloudflare is also how to get back in after losing every admin password,
 * while a password changed in the app isn't undone by the old value.
 *
 * Returns true when it changed something and sign-in is worth retrying.
 */
export async function applyDeployAdmin(event: H3Event, submitted: { email?: unknown; password?: unknown }) {
  const env = getCloudflareEnv(event);
  const email = env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.ADMIN_PASSWORD;

  if (!email || !password) {
    const [accounts] = await db.select({ total: count() }).from(schema.user);
    if (accounts?.total) return false;
    throw createError({
      statusCode: 503,
      message: "There is no admin yet. Set ADMIN_EMAIL and ADMIN_PASSWORD in this Worker's settings, then sign in with them.",
    });
  }

  if (typeof submitted.email !== "string" || typeof submitted.password !== "string") return false;
  if (submitted.email.trim().toLowerCase() !== email) return false;
  if (await sha256(submitted.password) !== await sha256(password)) return false;
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw createError({
      statusCode: 503,
      message: `ADMIN_PASSWORD needs at least ${MIN_PASSWORD_LENGTH} characters. Change it in this Worker's settings.`,
    });
  }

  const settings = await getSettings();
  if (settings?.adminSeedEmail === email && settings.adminSeedHash) {
    const { password: passwords } = await createAuth(event).$context;
    if (await passwords.verify({ hash: settings.adminSeedHash, password })) return false;
  }

  const passwordHash = await hashPassword(event, password);
  const applied = saveSettingsStatement({ adminSeedEmail: email, adminSeedHash: passwordHash });
  const existing = await db.query.user.findFirst({ where: eq(schema.user.email, email) });

  if (existing) {
    await db.batch([
      db.update(schema.user).set({ role: "admin", deactivatedAt: null, updatedAt: new Date() }).where(eq(schema.user.id, existing.id)),
      setPasswordStatement(existing.id, passwordHash),
      db.delete(schema.session).where(eq(schema.session.userId, existing.id)),
      applied,
    ]);
  } else {
    await db.batch([
      ...createAccountStatements({ id: crypto.randomUUID(), name: "Admin", email, role: "admin", passwordHash }),
      db.delete(schema.invites).where(eq(schema.invites.email, email)),
      applied,
    ]);
  }
  return true;
}

export async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

/** An unguessable token for a link, safe to put after `#`. */
export function createLinkToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
