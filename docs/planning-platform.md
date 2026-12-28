# Planning platform

SupaPoker covers work from request to merged code:

```
Request -> Triage -> Backlog -> Planning poker -> Sprint board -> Code review -> Done
```

Projects, time tracking, and a personal dashboard sit beside that line. Everything belongs to a **workspace** at `/w/<slug>`. Standalone poker rooms at `/rooms` keep working without one, guests included.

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
- Roles: `owner` > `admin` > `member` > `requester`. Requesters can submit requests and follow their own.

## Server rules

- Routes live under `server/api/workspaces/[workspace]/`. Start each one with `requireWorkspace(event, minimumRole)`, and scope every query by `workspace.id`. An id from the client proves nothing.
- Create items with `createWorkItem()`. Change them only with `updateWorkItem()`, which validates references, keeps status and sprint consistent, and records activity. Automated changes pass `actorUserId: null`.
- Map rows to `shared/types/planning.ts` shapes before returning them. Never return a raw workspace row, which holds the webhook secret.
- Validate input with zod, using the enum lists in `shared/utils/planning.ts`.
- D1 has no interactive transactions. Use `db.batch([...])`, and chunk `IN (...)` lists by `D1_MAX_BOUND_PARAMETERS`.

## Client rules

- Pages use `definePageMeta({ layout: "workspace", middleware: ["registered-auth"] })` and `<WorkspacePage>`. `/w/**` is client-rendered.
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

With the server running, `scripts/dev-session.mjs` creates a verified local user and prints a session cookie.
