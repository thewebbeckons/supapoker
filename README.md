# SupaPoker

Project planning from request to merged code, running on your own Cloudflare account.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/thewebbeckons/supapoker)

```
Request -> Triage -> Backlog -> Planning poker -> Sprint board -> Code review
```

- **Requests and triage.** Anyone you invite can send a request. The team accepts it into the backlog or declines it with a reason.
- **Planning poker.** Each workspace has a live table. Finishing a round saves the estimate on the item.
- **Sprint board and code review.** Pull requests link to items by branch name or title, such as `ops-42-login`, and move them across the board.
- **Time.** Run a timer or log hours against projects and assets, then report and export.
- **Dashboard.** Each person picks the projects they track and the details they see: repository, tech stack, infrastructure, lead, status, and latest update.

## Deploy your own

Click the button above. Cloudflare copies this repository to your GitHub or GitLab account, creates the database and storage, and asks for three values:

| Value | What to enter |
|---|---|
| `ADMIN_EMAIL` | The first admin's email address |
| `ADMIN_PASSWORD` | Their password, at least 8 characters |
| `BETTER_AUTH_SECRET` | A random value of at least 32 characters. `openssl rand -base64 32` makes one |

When it finishes, open the Worker's address and log in with that email and password. Create a workspace, then invite people under **People**.

One copy of SupaPoker is one organization, with as many workspaces as you have teams. It uses Workers, D1, R2, and Durable Objects, and Cloudflare's pricing for those applies. R2 has to be turned on in your Cloudflare account first.

### People and passwords

SupaPoker doesn't send email. Inviting someone gives you a link to pass on, which works once within 14 days. Password resets work the same way, with a link that lasts 24 hours.

**Locked out of every admin account?** Change `ADMIN_PASSWORD` in the Worker's settings on Cloudflare, then log in with `ADMIN_EMAIL` and the new password. A changed value is applied once. After that, manage the password in the app.

### GitHub pull requests

In a workspace's settings, create a webhook secret and follow the steps shown to add the webhook to your repository. SupaPoker only receives events, so it needs no access to your code.

### Deploying from the command line

```bash
pnpm install
pnpm wrangler login
pnpm wrangler d1 create supapoker         # put the id it prints in wrangler.jsonc, as "database_id"
pnpm wrangler r2 bucket create supapoker-avatars
pnpm build
pnpm run deploy                           # applies database migrations, then deploys
pnpm wrangler secret put BETTER_AUTH_SECRET
pnpm wrangler secret put ADMIN_EMAIL
pnpm wrangler secret put ADMIN_PASSWORD
```

## Develop

```bash
pnpm install
cp .env.example .env    # fill in the three values
pnpm dev
```

This builds the Worker, updates a local database, and serves the app at `http://localhost:8787`. Run it again after a change; there is no hot reload, because `nuxt dev` can't run the Durable Object behind the poker table.

```bash
pnpm typecheck
pnpm test
pnpm db:generate        # after changing server/db/schema.ts
```

Built with Nuxt, Nuxt UI, Better Auth, and Drizzle. [docs/planning-platform.md](docs/planning-platform.md) explains the data model and conventions. The project website is a separate static site in [`site/`](site).
