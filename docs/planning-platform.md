# Planning platform

SupaPoker covers work from request to merged code:

```
Request -> Triage -> Backlog -> Planning poker -> Sprint board -> Code review -> Done
```

Projects, time tracking, and a personal dashboard sit beside that line.

## Accounts and workspaces

One installation is one organization. It holds people and workspaces.

- Accounts are `admin` or `member`. Admins manage people, create workspaces, and are admins of every workspace. There is always at least one active admin.
- A **workspace** is one team's flow from request to review, with exactly one planning poker table. Roles: `admin` > `member` > `requester`. Requesters can submit requests and follow their own. Everyone but account admins needs a `workspace_members` row. `effectiveWorkspaceRole()` is the one place this is decided.
- There is no public sign-up. Accounts come from an invite link, or from the admin set at deploy time.
- Nobody is deleted. Turning an account off ends its sessions and access and keeps its work, time, and workspace roles for when it's turned back on.

### The deploy-time admin

`applyDeployAdmin()` runs after a failed sign-in, and only when the submitted credentials equal `ADMIN_EMAIL` and `ADMIN_PASSWORD`. It creates that admin, or resets an existing account to it. `settings` remembers which values were applied, so the same values are never applied twice: a password changed in the app stays changed, and setting a new `ADMIN_PASSWORD` is how to recover a locked-out installation.

### Links

Invite and password reset links carry their token after the `#`, so it never reaches request logs, and the page posts it in a request body. Invite tokens are stored hashed. Making a new invite for the same address replaces the old link.

## Model

One `work_items` row travels the whole way; its `status` is its stage.

| Stage | `status` | Notes |
|---|---|---|
| Triage | `triage` | Every request lands here |
| Backlog | `backlog` | Accepted. Poker sets `estimate` without changing status |
| Sprint board | `todo`, `in_progress`, `in_review`, `done` | Always has a `sprintId` |
| Declined | `declined` | Keeps `declineReason` |

- A workspace has at most one `active` sprint (enforced by a partial unique index).
- A person has at most one running timer, across all workspaces (same).
- `projects.kind` is `project` or `asset`. Both have the same metadata and can both have time logged against them.

## Server rules

- Routes live under `server/api/workspaces/[workspace]/`. Start each one with `requireWorkspace(event, minimumRole)`, and scope every query by `workspace.id`. Routes for people, invites, settings, and creating workspaces start with `requireAdmin(event)`. An id from the client proves nothing.
- Create items with `createWorkItem()`. Change them only with `updateWorkItem()`, which validates references, keeps status and sprint consistent, and records activity. Automated changes pass `actorUserId: null`.
- Map rows to `shared/types/planning.ts` shapes before returning them. Never return a raw workspace row, which holds the webhook secret.
- Validate input with zod, using the enum lists in `shared/utils/planning.ts`.
- Import the database with `import { db, schema } from "#server/db"`.
- When someone's access or name changes, call `syncRoomSessions()` so the poker table updates and disconnects anyone who lost access.
- D1 has no interactive transactions. Use `db.batch([...])`, and chunk `IN (...)` lists by `D1_MAX_BOUND_PARAMETERS`.

## Client rules

- Pages use `definePageMeta({ layout: "workspace", middleware: ["registered-auth"] })` and `<WorkspacePage>`. The whole app is client-rendered (`ssr: false`).
- `useWorkspace()` gives `path()`, `api()`, and `can()`. Also shared: `useWorkspaceMembers()`, `useProjectOptions()`, `usePipeline()` (refresh it after anything changes stage), and `apiErrorMessage()`.
- Open an item from anywhere with `useWorkItemPanel().open(item.number)`. Watch its `revision` to refresh a list after the panel saves.
- Labels, icons, and colours for enums come from the `*_DISPLAY` maps. Badges: `WorkStatusBadge`, `WorkPriorityIcon`, `WorkTypeIcon`. Empty lists: `WorkspaceEmptyState`.

## Design

Modelled on evlog.dev. The tokens are in `app/assets/css/main.css`.

- Near-black ground, three slightly lighter surfaces, one-pixel borders. No drop shadows, no gradients behind content, no rounded corners.
- Use Nuxt UI semantic classes (`text-muted`, `bg-elevated`, `border-default`), never `text-neutral-400` or hex values. `signal-*` is the blue scale.
- Geist at regular and medium weights. `display` is for large headings. Sentence case everywhere: no uppercase eyebrow labels.
- `font-mono` only for machine-made values: item refs, counts, durations, branches, repos, dates in tables.
- Blue means "active" or "selected". One `color="primary"` solid button per view, and it renders as a light plate with a cut corner. Everything else is `neutral` with `outline` or `ghost`.
- Prefer rows and hairlines to cards inside cards. Dense, scannable, calm.
- Motion is short (under 250ms) and only shows a change of state.

## Running it locally

Copy `.env.example` to `.env`, fill it in, and run `pnpm dev`. Sign in with the admin email and password you chose. To start over, delete `.wrangler/state`.
