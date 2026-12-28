import { sql } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { CARD_DECK_IDS } from "../../app/utils/card-decks";
import type { DashboardConfig, InviteWorkspace, ProjectLink } from "../../shared/types/planning";
import {
  CHECKS_STATES,
  ORGANIZATION_ROLES,
  PROJECT_HEALTHS,
  PROJECT_KINDS,
  PROJECT_STATUSES,
  PULL_REQUEST_STATES,
  REVIEW_STATES,
  SPRINT_STATUSES,
  WORK_ITEM_ACTIVITY_KINDS,
  WORK_ITEM_PRIORITIES,
  WORK_ITEM_STATUSES,
  WORK_ITEM_TYPES,
  WORKSPACE_ROLES,
} from "../../shared/utils/planning";

export const user = sqliteTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailVerified: integer("emailVerified", { mode: "boolean" }).notNull().default(false),
    isAnonymous: integer("isAnonymous", { mode: "boolean" }).default(false),
    image: text("image"),
    createdAt: integer("createdAt", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
    updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  table => ({
    emailIdx: uniqueIndex("user_email_idx").on(table.email),
  }),
);

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
    token: text("token").notNull(),
    createdAt: integer("createdAt", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
    updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
    ipAddress: text("ipAddress"),
    userAgent: text("userAgent"),
    userId: text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
  },
  table => ({
    tokenIdx: uniqueIndex("session_token_idx").on(table.token),
    userIdIdx: index("session_userId_idx").on(table.userId),
  }),
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("accountId").notNull(),
    providerId: text("providerId").notNull(),
    userId: text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("accessToken"),
    refreshToken: text("refreshToken"),
    idToken: text("idToken"),
    accessTokenExpiresAt: integer("accessTokenExpiresAt", { mode: "timestamp" }),
    refreshTokenExpiresAt: integer("refreshTokenExpiresAt", { mode: "timestamp" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("createdAt", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
    updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  table => ({
    providerAccountIdx: uniqueIndex("account_providerId_accountId_idx").on(table.providerId, table.accountId),
    userIdIdx: index("account_userId_idx").on(table.userId),
  }),
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
    createdAt: integer("createdAt", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
    updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  table => ({
    identifierIdx: index("verification_identifier_idx").on(table.identifier),
  }),
);

export const rateLimit = sqliteTable(
  "rateLimit",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull(),
    count: integer("count").notNull(),
    lastRequest: integer("lastRequest").notNull(),
  },
  table => ({
    keyIdx: uniqueIndex("rate_limit_key_idx").on(table.key),
  }),
);

export const profiles = sqliteTable("profiles", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  avatarPath: text("avatar_path"),
  lastActiveAt: integer("last_active_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});

/**
 * Standalone rooms from before workspaces, along with `roomParticipants` and
 * `guestRoomOwnerships`. Nothing creates these now; they're kept so existing
 * data survives until someone decides to drop it.
 */
export const rooms = sqliteTable("rooms", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  adminUserId: text("admin_user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  cardDeckId: text("card_deck_id", {
    enum: ["modified-fibonacci", "fibonacci", "t-shirt", "effort", "powers-of-two", "linear", "custom"],
  }).notNull().default("modified-fibonacci"),
  cardValues: text("card_values").notNull().default('["0","0.5","1","2","3","5","8","13","20","40","100","?","☕"]'),
  activeStoryTitle: text("active_story_title"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});

export const roomParticipants = sqliteTable(
  "room_participants",
  {
    roomId: text("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    joinedAt: integer("joined_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  table => ({
    pk: primaryKey({ columns: [table.roomId, table.userId] }),
  }),
);

export const guestRoomOwnerships = sqliteTable(
  "guest_room_ownerships",
  {
    userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
    roomId: text("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  table => ({
    roomIdIdx: uniqueIndex("guest_room_ownerships_room_id_idx").on(table.roomId),
  }),
);

/* -------------------------------------------------------------------------- */
/* Planning platform                                                          */
/*                                                                            */
/* Organizations hold people and workspaces; workspaces hold the work. Enum   */
/* values come from `shared/utils/planning.ts` so the client, server, and     */
/* database agree.                                                            */
/* -------------------------------------------------------------------------- */

const createdAt = () => integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date());
const updatedAt = () => integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date());

export const organizations = sqliteTable(
  "organizations",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    createdByUserId: text("created_by_user_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => ({
    slugIdx: uniqueIndex("organizations_slug_idx").on(table.slug),
  }),
);

export const organizationMembers = sqliteTable(
  "organization_members",
  {
    organizationId: text("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: ORGANIZATION_ROLES }).notNull().default("member"),
    joinedAt: integer("joined_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  table => ({
    pk: primaryKey({ columns: [table.organizationId, table.userId] }),
    userIdx: index("organization_members_user_idx").on(table.userId),
  }),
);

/**
 * People added by email who haven't joined yet. There is no invite token: the
 * person signs in with that verified address and accepts from inside the app.
 */
export const organizationInvites = sqliteTable(
  "organization_invites",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    /** Lowercase. */
    email: text("email").notNull(),
    role: text("role", { enum: ORGANIZATION_ROLES }).notNull().default("member"),
    /** Workspaces they join on accepting, with their role in each. */
    workspaces: text("workspaces", { mode: "json" }).$type<InviteWorkspace[]>().notNull().default(sql`'[]'`),
    invitedByUserId: text("invited_by_user_id").references(() => user.id, { onDelete: "set null" }),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
  },
  table => ({
    emailIdx: uniqueIndex("organization_invites_email_idx").on(table.organizationId, table.email),
    lookupIdx: index("organization_invites_lookup_idx").on(table.email),
  }),
);

export const workspaces = sqliteTable(
  "workspaces",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    /** Prefix for work item references, e.g. `OPS` in `OPS-42`. */
    itemPrefix: text("item_prefix").notNull(),
    /** Last allocated work item number. Only ever incremented atomically. */
    itemCounter: integer("item_counter").notNull().default(0),
    /** HMAC secret for the inbound GitHub webhook. Never returned by list APIs. */
    githubWebhookSecret: text("github_webhook_secret"),
    createdByUserId: text("created_by_user_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => ({
    slugIdx: uniqueIndex("workspaces_slug_idx").on(table.slug),
    organizationIdx: index("workspaces_organization_idx").on(table.organizationId),
  }),
);

/**
 * Deck settings for a workspace's one planning poker table. The live session
 * is the `RoomSession` Durable Object named after the workspace id.
 */
export const pokerTables = sqliteTable("poker_tables", {
  workspaceId: text("workspace_id").primaryKey().references(() => workspaces.id, { onDelete: "cascade" }),
  cardDeckId: text("card_deck_id", { enum: CARD_DECK_IDS }).notNull().default("modified-fibonacci"),
  cardValues: text("card_values", { mode: "json" }).$type<string[]>().notNull(),
  updatedAt: updatedAt(),
});

/** Explicit access. Organization owners and admins have it without a row here. */
export const workspaceMembers = sqliteTable(
  "workspace_members",
  {
    workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: WORKSPACE_ROLES }).notNull().default("member"),
    joinedAt: integer("joined_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  },
  table => ({
    pk: primaryKey({ columns: [table.workspaceId, table.userId] }),
    userIdx: index("workspace_members_user_idx").on(table.userId),
  }),
);

export const projects = sqliteTable(
  "projects",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    kind: text("kind", { enum: PROJECT_KINDS }).notNull().default("project"),
    status: text("status", { enum: PROJECT_STATUSES }).notNull().default("planned"),
    health: text("health", { enum: PROJECT_HEALTHS }).notNull().default("on_track"),
    leadUserId: text("lead_user_id").references(() => user.id, { onDelete: "set null" }),
    /** Lowercase `owner/name`, matched against incoming GitHub webhooks. */
    repoFullName: text("repo_full_name"),
    productionUrl: text("production_url"),
    techStack: text("tech_stack", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    infrastructure: text("infrastructure", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    links: text("links", { mode: "json" }).$type<ProjectLink[]>().notNull().default(sql`'[]'`),
    targetDate: text("target_date"),
    archivedAt: integer("archived_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => ({
    workspaceIdx: index("projects_workspace_idx").on(table.workspaceId),
    repoIdx: index("projects_repo_idx").on(table.workspaceId, table.repoFullName),
  }),
);

export const projectUpdates = sqliteTable(
  "project_updates",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    authorUserId: text("author_user_id").references(() => user.id, { onDelete: "set null" }),
    health: text("health", { enum: PROJECT_HEALTHS }).notNull(),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  table => ({
    projectIdx: index("project_updates_project_idx").on(table.projectId, table.createdAt),
  }),
);

export const sprints = sqliteTable(
  "sprints",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    goal: text("goal"),
    status: text("status", { enum: SPRINT_STATUSES }).notNull().default("planned"),
    startsOn: text("starts_on"),
    endsOn: text("ends_on"),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => ({
    workspaceIdx: index("sprints_workspace_idx").on(table.workspaceId, table.status),
    /** A workspace runs one sprint at a time. */
    activeIdx: uniqueIndex("sprints_one_active_idx").on(table.workspaceId).where(sql`status = 'active'`),
  }),
);

export const workItems = sqliteTable(
  "work_items",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    type: text("type", { enum: WORK_ITEM_TYPES }).notNull().default("feature"),
    status: text("status", { enum: WORK_ITEM_STATUSES }).notNull().default("triage"),
    priority: text("priority", { enum: WORK_ITEM_PRIORITIES }).notNull().default("none"),
    /** Ascending position within its status list. Sparse, so moves touch one row. */
    sortOrder: real("sort_order").notNull().default(0),
    projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
    sprintId: text("sprint_id").references(() => sprints.id, { onDelete: "set null" }),
    requesterUserId: text("requester_user_id").references(() => user.id, { onDelete: "set null" }),
    assigneeUserId: text("assignee_user_id").references(() => user.id, { onDelete: "set null" }),
    estimate: real("estimate"),
    declineReason: text("decline_reason"),
    /** The item's story on the workspace's poker table, once sent there. */
    pokerStoryId: text("poker_story_id"),
    triagedAt: integer("triaged_at", { mode: "timestamp" }),
    startedAt: integer("started_at", { mode: "timestamp" }),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => ({
    numberIdx: uniqueIndex("work_items_number_idx").on(table.workspaceId, table.number),
    statusIdx: index("work_items_status_idx").on(table.workspaceId, table.status, table.sortOrder),
    projectIdx: index("work_items_project_idx").on(table.projectId),
    sprintIdx: index("work_items_sprint_idx").on(table.sprintId),
    pokerIdx: uniqueIndex("work_items_poker_story_idx").on(table.workspaceId, table.pokerStoryId),
  }),
);

export const workItemActivity = sqliteTable(
  "work_item_activity",
  {
    id: text("id").primaryKey(),
    workItemId: text("work_item_id").notNull().references(() => workItems.id, { onDelete: "cascade" }),
    /** Null for automated changes, such as a GitHub webhook moving an item. */
    actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
    kind: text("kind", { enum: WORK_ITEM_ACTIVITY_KINDS }).notNull(),
    body: text("body"),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    createdAt: createdAt(),
  },
  table => ({
    itemIdx: index("work_item_activity_item_idx").on(table.workItemId, table.createdAt),
  }),
);

export const pullRequests = sqliteTable(
  "pull_requests",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
    repoFullName: text("repo_full_name").notNull(),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    authorLogin: text("author_login").notNull(),
    authorAvatarUrl: text("author_avatar_url"),
    headBranch: text("head_branch").notNull(),
    headSha: text("head_sha"),
    state: text("state", { enum: PULL_REQUEST_STATES }).notNull(),
    reviewState: text("review_state", { enum: REVIEW_STATES }).notNull().default("pending"),
    checksState: text("checks_state", { enum: CHECKS_STATES }).notNull().default("none"),
    additions: integer("additions").notNull().default(0),
    deletions: integer("deletions").notNull().default(0),
    openedAt: integer("opened_at", { mode: "timestamp" }).notNull(),
    mergedAt: integer("merged_at", { mode: "timestamp" }),
    /** GitHub's own `updated_at`; older webhook deliveries are ignored. */
    githubUpdatedAt: integer("github_updated_at", { mode: "timestamp" }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => ({
    numberIdx: uniqueIndex("pull_requests_number_idx").on(table.workspaceId, table.repoFullName, table.number),
    stateIdx: index("pull_requests_state_idx").on(table.workspaceId, table.state),
    shaIdx: index("pull_requests_sha_idx").on(table.workspaceId, table.headSha),
  }),
);

export const pullRequestWorkItems = sqliteTable(
  "pull_request_work_items",
  {
    pullRequestId: text("pull_request_id").notNull().references(() => pullRequests.id, { onDelete: "cascade" }),
    workItemId: text("work_item_id").notNull().references(() => workItems.id, { onDelete: "cascade" }),
  },
  table => ({
    pk: primaryKey({ columns: [table.pullRequestId, table.workItemId] }),
    itemIdx: index("pull_request_work_items_item_idx").on(table.workItemId),
  }),
);

/** One row per reviewer, so the PR's overall review state can be recomputed. */
export const pullRequestReviews = sqliteTable(
  "pull_request_reviews",
  {
    pullRequestId: text("pull_request_id").notNull().references(() => pullRequests.id, { onDelete: "cascade" }),
    reviewerLogin: text("reviewer_login").notNull(),
    state: text("state", { enum: REVIEW_STATES }).notNull(),
    submittedAt: integer("submitted_at", { mode: "timestamp" }).notNull(),
  },
  table => ({
    pk: primaryKey({ columns: [table.pullRequestId, table.reviewerLogin] }),
  }),
);

/**
 * One row per check suite on a commit, so a passing suite can't hide a failing
 * one. `pull_requests.checks_state` is the combined result. Keyed by commit
 * because a suite can report before its pull request event arrives.
 */
export const pullRequestChecks = sqliteTable(
  "pull_request_checks",
  {
    workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    repoFullName: text("repo_full_name").notNull(),
    headSha: text("head_sha").notNull(),
    suiteId: text("suite_id").notNull(),
    state: text("state", { enum: CHECKS_STATES }).notNull(),
    githubUpdatedAt: integer("github_updated_at", { mode: "timestamp" }).notNull(),
  },
  table => ({
    pk: primaryKey({ columns: [table.workspaceId, table.repoFullName, table.headSha, table.suiteId] }),
  }),
);

/** Processed GitHub delivery ids, so redelivered webhooks are no-ops. */
export const githubDeliveries = sqliteTable("github_deliveries", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  event: text("event").notNull(),
  createdAt: createdAt(),
});

export const timeEntries = sqliteTable(
  "time_entries",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    workItemId: text("work_item_id").references(() => workItems.id, { onDelete: "set null" }),
    note: text("note"),
    /** The user's local calendar day, `YYYY-MM-DD`. Reports group on this. */
    entryDate: text("entry_date").notNull(),
    startedAt: integer("started_at", { mode: "timestamp" }),
    /** Null while the timer is running. */
    durationSeconds: integer("duration_seconds"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => ({
    workspaceDateIdx: index("time_entries_workspace_date_idx").on(table.workspaceId, table.entryDate),
    userDateIdx: index("time_entries_user_date_idx").on(table.userId, table.entryDate),
    projectIdx: index("time_entries_project_idx").on(table.projectId),
    itemIdx: index("time_entries_item_idx").on(table.workItemId),
    /** One running timer per person, across every workspace. */
    runningIdx: uniqueIndex("time_entries_one_running_idx").on(table.userId).where(sql`duration_seconds is null`),
  }),
);

/** Each member's own dashboard for a workspace. */
export const dashboards = sqliteTable(
  "dashboards",
  {
    workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    config: text("config", { mode: "json" }).$type<DashboardConfig>().notNull(),
    updatedAt: updatedAt(),
  },
  table => ({
    pk: primaryKey({ columns: [table.workspaceId, table.userId] }),
  }),
);
