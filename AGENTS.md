# agents.md

SupaPoker is an open source project planning app that each team deploys to its own Cloudflare account. One installation is one organization.

## Commands

- Use `pnpm`.
- `pnpm install`
- `pnpm dev` builds the Worker and serves it on port 8787 with local D1, R2, and Durable Objects
- `pnpm typecheck`
- `pnpm test`
- `pnpm build`
- `pnpm db:generate` after changing `server/db/schema.ts`
- `pnpm run deploy` applies remote migrations and deploys. Run `pnpm build` first.

## Stack

- Nuxt 4, Vue 3, and Nuxt UI, client-rendered
- Better Auth for email and password accounts
- Drizzle on Cloudflare D1, R2 for avatars, and a Durable Object for the live poker table
- `site/` is the separate project website. It has its own dependencies and shares no code with the app.

Keep dependencies few. The app sends no email, runs no analytics, and calls no third-party service.

## Notes

- Read `docs/planning-platform.md` before changing the data model, server routes, or design.
- `wrangler.jsonc` is the only Wrangler config, and the "Deploy to Cloudflare" button reads it along with `.env.example` and `cloudflare.bindings` in `package.json`. Keep the three in step.
- Keep poker UI components presentational where practical.
- Server APIs enforce workspace membership and admin permissions.
- One Durable Object instance coordinates each workspace's poker table.
- Poke notifications are visual-only bird emoji bursts, not audio.
