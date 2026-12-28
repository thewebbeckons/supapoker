import type {
  ChecksState,
  OrganizationRole,
  ProjectHealth,
  ProjectKind,
  ProjectStatus,
  PullRequestState,
  ReviewState,
  SprintStatus,
  WorkItemActivityKind,
  WorkItemPriority,
  WorkItemStatus,
  WorkItemType,
  WorkspaceRole,
} from "../utils/planning";

/** API shapes. Timestamps are ISO strings; `*On`/`*Date` are `YYYY-MM-DD`. */

export interface OrganizationRef {
  id: string;
  name: string;
  slug: string;
}

export interface Organization extends OrganizationRef {
  /** The caller's own role. */
  role: OrganizationRole;
}

export interface OrganizationMember extends Person {
  email: string;
  role: OrganizationRole;
  joinedAt: string;
  workspaces: { id: string; name: string; role: WorkspaceRole }[];
}

export interface InviteWorkspace {
  workspaceId: string;
  role: WorkspaceRole;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  itemPrefix: string;
  organization: OrganizationRef;
  /** The caller's effective role. */
  role: WorkspaceRole;
}

/** The minimum needed to render a person anywhere in the app. */
export interface Person {
  id: string;
  name: string;
  avatar: string | null;
}

export interface WorkspaceMember extends Person {
  role: WorkspaceRole;
  joinedAt: string;
}

export interface ProjectLink {
  label: string;
  url: string;
}

export interface ProjectRef {
  id: string;
  name: string;
  kind: ProjectKind;
}

export interface Project extends ProjectRef {
  description: string | null;
  status: ProjectStatus;
  health: ProjectHealth;
  lead: Person | null;
  repoFullName: string | null;
  productionUrl: string | null;
  techStack: string[];
  infrastructure: string[];
  links: ProjectLink[];
  targetDate: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectUpdate {
  id: string;
  projectId: string;
  author: Person | null;
  health: ProjectHealth;
  body: string;
  createdAt: string;
}

export interface Sprint {
  id: string;
  name: string;
  goal: string | null;
  status: SprintStatus;
  startsOn: string | null;
  endsOn: string | null;
  completedAt: string | null;
}

export interface WorkItem {
  id: string;
  number: number;
  /** Display reference, e.g. `OPS-42`. */
  ref: string;
  title: string;
  description: string | null;
  type: WorkItemType;
  status: WorkItemStatus;
  priority: WorkItemPriority;
  sortOrder: number;
  project: ProjectRef | null;
  sprintId: string | null;
  requester: Person | null;
  assignee: Person | null;
  estimate: number | null;
  declineReason: string | null;
  pokerStoryId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkItemActivity {
  id: string;
  kind: WorkItemActivityKind;
  actor: Person | null;
  body: string | null;
  fromValue: string | null;
  toValue: string | null;
  createdAt: string;
}

export interface PullRequest {
  id: string;
  repoFullName: string;
  number: number;
  title: string;
  url: string;
  authorLogin: string;
  authorAvatarUrl: string | null;
  headBranch: string;
  state: PullRequestState;
  reviewState: ReviewState;
  checksState: ChecksState;
  additions: number;
  deletions: number;
  project: ProjectRef | null;
  workItems: Pick<WorkItem, "id" | "ref" | "title" | "status">[];
  openedAt: string;
  mergedAt: string | null;
  updatedAt: string;
}

export interface TimeEntry {
  id: string;
  user: Person;
  project: ProjectRef;
  workItem: Pick<WorkItem, "id" | "ref" | "title"> | null;
  note: string | null;
  entryDate: string;
  startedAt: string | null;
  /** Null while the timer is running. */
  durationSeconds: number | null;
}

export const DASHBOARD_FIELDS = [
  "status", "lead", "repo", "techStack", "infrastructure", "targetDate",
  "progress", "pullRequests", "time", "latestUpdate",
] as const;
export type DashboardField = (typeof DASHBOARD_FIELDS)[number];

export interface DashboardConfig {
  /** Tracked projects, in display order. */
  projectIds: string[];
  /** Metadata shown on each project card. */
  fields: DashboardField[];
  layout: "grid" | "list";
}
