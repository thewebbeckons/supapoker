# Supapoker

Project planning from request to merged code, with real-time planning poker in the middle. Built with Nuxt 4, Cloudflare, NuxtHub, Better Auth, and Nuxt UI.

## Features

- Accounts with email and password or GitHub, through Better Auth.
- Organizations that hold people and workspaces.
- Workspaces that carry work from request to triage, backlog, planning poker, sprint board, and code review.
- Real-time poker voting on Cloudflare Durable Objects.
- Time tracking against projects and assets, and a dashboard each person can customize.
- D1 for durable data, R2 for avatars, Resend for email.

See [docs/planning-platform.md](docs/planning-platform.md) for the model and conventions.

## Setup

```bash
pnpm install
```

Create `.env` from `.env.example`:

```bash
BETTER_AUTH_SECRET=your-secret-at-least-32-characters
GITHUB_CLIENT_ID=your-github-oauth-client-id
GITHUB_CLIENT_SECRET=your-github-oauth-client-secret
NUXT_PUBLIC_SITE_URL=http://localhost:8787
RESEND_API_KEY=re_your_api_key
EMAIL_FROM=SupaPoker <noreply@your-domain.com>
```

## Development

```bash
pnpm run dev
```

This builds the app, applies pending migrations to the persistent local D1 database, and starts Wrangler on `http://localhost:8787`. Running the built Worker is required for local Durable Object RPC and WebSocket support.

For UI-only work with Nuxt hot module replacement, use:

```bash
pnpm run dev:nuxt
```

The Nuxt-only server uses NuxtHub's local SQLite driver, but it does not run the room Durable Object. Generate migrations after schema changes:

```bash
pnpm run db:generate
pnpm run db:migrate
```

## Cloudflare

The app uses these Cloudflare bindings:

- D1 through NuxtHub `hub.db`
- R2 through NuxtHub `hub.blob`
- `ROOM_SESSION` Durable Object for room realtime state

Transactional email is sent through Resend. Verify the sender domain in Resend, then add the
production API key as an encrypted Worker secret:

```bash
pnpm wrangler secret put RESEND_API_KEY
```

Useful commands:

```bash
pnpm run build
pnpm run cf:preview
pnpm run cf:deploy
```
