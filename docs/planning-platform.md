# Planning platform

SupaPoker covers work from request to merged code:

```
Request -> Triage -> Backlog -> Planning poker -> Sprint board -> Code review -> Done
```

Projects, time tracking, and a personal dashboard sit beside that line.

## Accounts, organizations, workspaces

```
Account -> Organization (/o/<slug>) -> Workspaces (/w/<slug>) -> all the work
```

- Everyone has an account. There is no guest access and no join link.
- An **organization** holds people and workspaces. Roles: `owner` > `admin` > `member`. A person can belong to several.
- A **workspace** is one team's flow from request to review, with exactly one planning poker table. Roles: `admin` > `member` > `requester`. Requesters can submit requests and follow their own.
- Organization owners and admins are admins of every workspace in it. Everyone else needs a `workspace_members` row. `effectiveWorkspaceRole()` is the one place this is decided.
- People are added by email. An `organization_invites` row waits for someone to sign in with that **verified** address and accept. The email is only a notification: it carries no secret, and joining works without it.

Guest accounts and standalone rooms from the earlier version are no longer reachable. Their tables stay in the database, and stale guests are still deleted by the nightly job.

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

- Routes live under `server/api/workspaces/[workspace]/`. Start each one with `requireWorkspace(event, minimumRole)`, and scope every query by `workspace.id`. Organization routes live under `server/api/organizations/[organization]/` and start with `requireOrganization(event, minimumRole)`. An id from the client proves nothing.
- Create items with `createWorkItem()`. Change them only with `updateWorkItem()`, which validates references, keeps status and sprint consistent, and records activity. Automated changes pass `actorUserId: null`.
- Map rows to `shared/types/planning.ts` shapes before returning them. Never return a raw workspace row, which holds the webhook secret.
- Validate input with zod, using the enum lists in `shared/utils/planning.ts`.
- D1 has no interactive transactions. Use `db.batch([...])`, and chunk `IN (...)` lists by `D1_MAX_BOUND_PARAMETERS`.

## Client rules

- Pages use `definePageMeta({ layout: "workspace", middleware: ["registered-auth"] })` and `<WorkspacePage>`. `/w/**` and `/o/**` are client-rendered.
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

`pnpm dev` builds the Worker and serves it on port 8787 with local D1 and Durable Objects. `pnpm dev:nuxt` needs `@libsql/client`, which isn't installed.

With the server running, `scripts/dev-session.mjs` creates a verified local user and prints a session cookie. Create an organization with `POST /api/organizations`, then a workspace with `POST /api/organizations/<slug>/workspaces`.
