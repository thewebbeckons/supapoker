/**
 * The planning platform's vocabulary. Every enum column in the database, every
 * request validator, and every badge in the UI derives from these lists.
 *
 * Keep this file free of framework imports: drizzle-kit and `node --test` both
 * load it directly.
 */

export const ORGANIZATION_ROLES = ["owner", "admin", "member"] as const;
export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

const ORGANIZATION_ROLE_RANK: Record<OrganizationRole, number> = { member: 0, admin: 1, owner: 2 };

export function hasOrganizationRole(role: OrganizationRole, minimum: OrganizationRole) {
  return ORGANIZATION_ROLE_RANK[role] >= ORGANIZATION_ROLE_RANK[minimum];
}

export const WORKSPACE_ROLES = ["admin", "member", "requester"] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

/** Higher outranks lower. `requester` can submit and follow requests only. */
const ROLE_RANK: Record<WorkspaceRole, number> = { requester: 0, member: 1, admin: 2 };

/**
 * A person's role in a workspace. Organization owners and admins run every
 * workspace; everyone else needs to have been added. Null means no access.
 */
export function effectiveWorkspaceRole(
  organizationRole: OrganizationRole,
  workspaceRole: WorkspaceRole | null,
): WorkspaceRole | null {
  return hasOrganizationRole(organizationRole, "admin") ? "admin" : workspaceRole;
}

export function hasWorkspaceRole(role: WorkspaceRole, minimum: WorkspaceRole) {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

/**
 * An item's place in the workflow:
 *
 *   triage -> backlog -> todo -> in_progress -> in_review -> done
 *          \-> declined
 *
 * `triage` is where submitted requests land. `backlog` is accepted work, and
 * planning poker estimates items without moving them out of it. `todo` onwards
 * is the sprint board, so those items always have a `sprintId`.
 */
export const WORK_ITEM_STATUSES = [
  "triage", "backlog", "todo", "in_progress", "in_review", "done", "declined",
] as const;
export type WorkItemStatus = (typeof WORK_ITEM_STATUSES)[number];

export const BOARD_STATUSES = ["todo", "in_progress", "in_review", "done"] as const satisfies readonly WorkItemStatus[];
export type BoardStatus = (typeof BOARD_STATUSES)[number];

export function isBoardStatus(status: WorkItemStatus): status is BoardStatus {
  return (BOARD_STATUSES as readonly string[]).includes(status);
}

export const WORK_ITEM_TYPES = ["feature", "bug", "chore", "support"] as const;
export type WorkItemType = (typeof WORK_ITEM_TYPES)[number];

export const WORK_ITEM_PRIORITIES = ["none", "low", "medium", "high", "urgent"] as const;
export type WorkItemPriority = (typeof WORK_ITEM_PRIORITIES)[number];

export const WORK_ITEM_ACTIVITY_KINDS = [
  "created", "comment", "status", "assignee", "priority", "project", "estimate", "sprint", "pull_request",
] as const;
export type WorkItemActivityKind = (typeof WORK_ITEM_ACTIVITY_KINDS)[number];

export const PROJECT_KINDS = ["project", "asset"] as const;
export type ProjectKind = (typeof PROJECT_KINDS)[number];

export const PROJECT_STATUSES = ["planned", "active", "paused", "maintenance", "completed"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_HEALTHS = ["on_track", "at_risk", "off_track"] as const;
export type ProjectHealth = (typeof PROJECT_HEALTHS)[number];

export const SPRINT_STATUSES = ["planned", "active", "completed"] as const;
export type SprintStatus = (typeof SPRINT_STATUSES)[number];

export const PULL_REQUEST_STATES = ["draft", "open", "merged", "closed"] as const;
export type PullRequestState = (typeof PULL_REQUEST_STATES)[number];

export const REVIEW_STATES = ["pending", "commented", "changes_requested", "approved"] as const;
export type ReviewState = (typeof REVIEW_STATES)[number];

export const CHECKS_STATES = ["none", "pending", "success", "failure"] as const;
export type ChecksState = (typeof CHECKS_STATES)[number];

type Tone = "neutral" | "primary" | "info" | "success" | "warning" | "error";
export interface EnumDisplay {
  label: string;
  icon: string;
  color: Tone;
}

export const WORK_ITEM_STATUS_DISPLAY: Record<WorkItemStatus, EnumDisplay> = {
  triage: { label: "Triage", icon: "i-lucide-inbox", color: "warning" },
  backlog: { label: "Backlog", icon: "i-lucide-circle-dashed", color: "neutral" },
  todo: { label: "To do", icon: "i-lucide-circle", color: "neutral" },
  in_progress: { label: "In progress", icon: "i-lucide-circle-dot", color: "primary" },
  in_review: { label: "In review", icon: "i-lucide-git-pull-request", color: "info" },
  done: { label: "Done", icon: "i-lucide-circle-check", color: "success" },
  declined: { label: "Declined", icon: "i-lucide-circle-x", color: "neutral" },
};

export const WORK_ITEM_TYPE_DISPLAY: Record<WorkItemType, EnumDisplay> = {
  feature: { label: "Feature", icon: "i-lucide-sparkles", color: "primary" },
  bug: { label: "Bug", icon: "i-lucide-bug", color: "error" },
  chore: { label: "Chore", icon: "i-lucide-wrench", color: "neutral" },
  support: { label: "Support", icon: "i-lucide-life-buoy", color: "warning" },
};

export const WORK_ITEM_PRIORITY_DISPLAY: Record<WorkItemPriority, EnumDisplay> = {
  none: { label: "No priority", icon: "i-lucide-minus", color: "neutral" },
  low: { label: "Low", icon: "i-lucide-signal-low", color: "neutral" },
  medium: { label: "Medium", icon: "i-lucide-signal-medium", color: "neutral" },
  high: { label: "High", icon: "i-lucide-signal-high", color: "warning" },
  urgent: { label: "Urgent", icon: "i-lucide-triangle-alert", color: "error" },
};

export const PROJECT_STATUS_DISPLAY: Record<ProjectStatus, EnumDisplay> = {
  planned: { label: "Planned", icon: "i-lucide-circle-dashed", color: "neutral" },
  active: { label: "Active", icon: "i-lucide-circle-dot", color: "primary" },
  paused: { label: "Paused", icon: "i-lucide-circle-pause", color: "warning" },
  maintenance: { label: "Maintenance", icon: "i-lucide-wrench", color: "neutral" },
  completed: { label: "Completed", icon: "i-lucide-circle-check", color: "success" },
};

export const PROJECT_HEALTH_DISPLAY: Record<ProjectHealth, EnumDisplay> = {
  on_track: { label: "On track", icon: "i-lucide-trending-up", color: "success" },
  at_risk: { label: "At risk", icon: "i-lucide-triangle-alert", color: "warning" },
  off_track: { label: "Off track", icon: "i-lucide-trending-down", color: "error" },
};

export const PULL_REQUEST_STATE_DISPLAY: Record<PullRequestState, EnumDisplay> = {
  draft: { label: "Draft", icon: "i-lucide-git-pull-request-draft", color: "neutral" },
  open: { label: "Open", icon: "i-lucide-git-pull-request", color: "success" },
  merged: { label: "Merged", icon: "i-lucide-git-merge", color: "primary" },
  closed: { label: "Closed", icon: "i-lucide-git-pull-request-closed", color: "error" },
};

export const REVIEW_STATE_DISPLAY: Record<ReviewState, EnumDisplay> = {
  pending: { label: "Awaiting review", icon: "i-lucide-clock", color: "neutral" },
  commented: { label: "Commented", icon: "i-lucide-message-square", color: "neutral" },
  changes_requested: { label: "Changes requested", icon: "i-lucide-file-diff", color: "warning" },
  approved: { label: "Approved", icon: "i-lucide-check", color: "success" },
};

export const CHECKS_STATE_DISPLAY: Record<ChecksState, EnumDisplay> = {
  none: { label: "No checks", icon: "i-lucide-minus", color: "neutral" },
  pending: { label: "Checks running", icon: "i-lucide-loader", color: "warning" },
  success: { label: "Checks passed", icon: "i-lucide-circle-check", color: "success" },
  failure: { label: "Checks failed", icon: "i-lucide-circle-x", color: "error" },
};

/** `formatItemRef("OPS", 42)` -> `OPS-42`. */
export function formatItemRef(prefix: string, number: number) {
  return `${prefix}-${number}`;
}

/** Finds every `PREFIX-123` in free text such as a branch name or PR title. */
export function parseItemNumbers(prefix: string, text: string): number[] {
  if (!/^[A-Z][A-Z0-9]{1,5}$/.test(prefix)) return [];
  const pattern = new RegExp(`(?<![A-Za-z0-9])${prefix}-(\\d{1,9})(?!\\d)`, "gi");
  return [...new Set([...text.matchAll(pattern)].map(match => Number(match[1])))].filter(value => value > 0);
}

export function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036F]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
}

/** `5400` -> `1h 30m`. Anything under a minute reads `0m`. */
export function formatDuration(totalSeconds: number) {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}
