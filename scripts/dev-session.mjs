// Local development only. Creates a verified user in the local D1 database that
// `pnpm dev` uses and prints a session cookie, so the signed-in app can be
// exercised without email verification or a captcha.
//
//   BETTER_AUTH_SECRET=... node scripts/dev-session.mjs [name] [workspace-slug] [role]
//
// Start `pnpm dev` once first so the database exists. With a workspace slug,
// the user also joins its organization and that workspace.
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const D1_DIRECTORY = ".wrangler/state/v3/d1/miniflare-D1DatabaseObject";

const secret = process.env.BETTER_AUTH_SECRET;
if (!secret) throw new Error("Set BETTER_AUTH_SECRET to the value the dev server uses.");

const [name = "Dev User", workspaceSlug, role = "member"] = process.argv.slice(2);
const databaseFile = readdirSync(D1_DIRECTORY).find(file => file.endsWith(".sqlite") && file !== "metadata.sqlite");
if (!databaseFile) throw new Error("No local D1 database found. Run `pnpm dev` once first.");
const db = new DatabaseSync(join(D1_DIRECTORY, databaseFile));
const now = Math.floor(Date.now() / 1000);
const email = `${name.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@example.test`;

let userId = db.prepare("select id from user where email = ?").get(email)?.id;
if (!userId) {
  userId = randomUUID();
  db.prepare("insert into user (id, name, email, emailVerified, isAnonymous, createdAt, updatedAt) values (?, ?, ?, 1, 0, ?, ?)")
    .run(userId, name, email, now, now);
}

const token = randomBytes(24).toString("base64url");
db.prepare("insert into session (id, expiresAt, token, createdAt, updatedAt, userId) values (?, ?, ?, ?, ?, ?)")
  .run(randomUUID(), now + 7 * 86400, token, now, now, userId);

if (workspaceSlug) {
  const workspace = db.prepare("select id, organization_id from workspaces where slug = ?").get(workspaceSlug);
  if (!workspace) throw new Error(`No workspace with slug ${workspaceSlug}.`);
  db.prepare("insert or ignore into organization_members (organization_id, user_id, role, joined_at) values (?, ?, 'member', ?)")
    .run(workspace.organization_id, userId, now);
  db.prepare("insert or replace into workspace_members (workspace_id, user_id, role, joined_at) values (?, ?, ?, ?)")
    .run(workspace.id, userId, role, now);
}

const signature = createHmac("sha256", secret).update(token).digest("base64");
console.log(`better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}`);
