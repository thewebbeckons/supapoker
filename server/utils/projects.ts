/**
 * Pure domain rules and row mappers for projects, project updates, and the
 * customizable dashboard.
 *
 * Kept free of Nuxt/Nitro/hub imports so `node --test` can load it directly.
 */

import {
  DASHBOARD_FIELDS,
  type DashboardConfig,
  type DashboardField,
  type Person,
  type Project,
  type ProjectLink,
  type ProjectUpdate,
} from "../../shared/types/planning.ts";
import type {
  ProjectHealth,
  ProjectKind,
  ProjectStatus,
} from "../../shared/utils/planning.ts";

export const MAX_TECH_STACK_TAGS = 20;
export const MAX_INFRASTRUCTURE_TAGS = 20;
export const MAX_PROJECT_LINKS = 10;
export const MAX_TAG_LENGTH = 60;
export const MAX_LINK_LABEL_LENGTH = 80;
export const MAX_URL_LENGTH = 2000;

/** A project without an update for at least this many days is visibly stale. */
export const STALE_UPDATE_DAYS = 14;

export const DEFAULT_DASHBOARD_FIELDS: readonly DashboardField[] = [
  "status",
  "lead",
  "repo",
  "progress",
  "latestUpdate",
] as const;

const DASHBOARD_FIELD_SET = new Set<string>(DASHBOARD_FIELDS);
const OWNER_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38})$/;
const REPO_PATTERN = /^[a-z0-9._-]{1,100}$/;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parses `owner/name` or a `github.com` repository URL into lowercase
 * `owner/name`. Returns `null` for anything else.
 */
export function parseRepoFullName(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  let pathPart = trimmed;

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      return null;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    if (host !== "github.com" && host !== "www.github.com") return null;
    if (url.username || url.password || url.search || url.hash) return null;
    pathPart = url.pathname.replace(/^\/+/, "");
  } else if (/^(?:www\.)?github\.com\//i.test(trimmed)) {
    pathPart = trimmed.replace(/^(?:www\.)?github\.com\//i, "");
  } else if (trimmed.includes(":")) {
    return null;
  }

  pathPart = pathPart.replace(/\/+$/, "");
  const segments = pathPart.split("/");
  if (segments.length !== 2) return null;

  const owner = segments[0]!.toLowerCase();
  let repo = segments[1]!.toLowerCase();
  if (repo.endsWith(".git")) repo = repo.slice(0, -4);

  if (!OWNER_PATTERN.test(owner)) return null;
  if (!REPO_PATTERN.test(repo) || repo === "." || repo === "..") return null;

  return `${owner}/${repo}`;
}

/**
 * Accepts only `http:` and `https:` URLs with a valid hostname. Rejects
 * `javascript:`, `data:`, relative URLs, and strings with control characters.
 */
export function normalizeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null;
  // Reject whitespace or ASCII control characters inside the URL.
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  if (!parsed.hostname) return null;

  return parsed.toString();
}

export function isValidIsoDate(raw: string): boolean {
  const match = ISO_DATE_PATTERN.exec(raw.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
  );
}

/**
 * Deduplicates tags case-insensitively while preserving first-seen casing and
 * enforcing length and count limits.
 */
export function normalizeTags(
  rawTags: readonly string[],
  maxCount: number,
): { ok: true; tags: string[] } | { ok: false; message: string } {
  const seen = new Set<string>();
  const tags: string[] = [];

  for (const raw of rawTags) {
    const tag = raw.trim();
    if (!tag) continue;
    if (tag.length > MAX_TAG_LENGTH) {
      return { ok: false, message: `Tags must be at most ${MAX_TAG_LENGTH} characters.` };
    }
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }

  if (tags.length > maxCount) {
    return { ok: false, message: `Use at most ${maxCount} tags.` };
  }

  return { ok: true, tags };
}

export function normalizeProjectLinks(
  rawLinks: readonly ProjectLink[],
  maxCount = MAX_PROJECT_LINKS,
): { ok: true; links: ProjectLink[] } | { ok: false; message: string } {
  if (rawLinks.length > maxCount) {
    return { ok: false, message: `Add at most ${maxCount} links.` };
  }

  const links: ProjectLink[] = [];
  for (const item of rawLinks) {
    const label = item.label.trim();
    if (!label) {
      return { ok: false, message: "Each link needs a label." };
    }
    if (label.length > MAX_LINK_LABEL_LENGTH) {
      return { ok: false, message: `Link labels must be at most ${MAX_LINK_LABEL_LENGTH} characters.` };
    }
    const url = normalizeHttpUrl(item.url);
    if (!url) {
      return { ok: false, message: `Link "${label}" must use an http or https URL.` };
    }
    links.push({ label, url });
  }

  return { ok: true, links };
}

export interface DashboardDefaultCandidate {
  id: string;
  status: ProjectStatus;
  archivedAt: Date | string | null;
}

/**
 * Sensible default dashboard when a member hasn't saved one: active unarchived
 * projects, falling back to all unarchived projects if none are active yet.
 */
export function buildDefaultDashboardConfig(
  workspaceProjects: readonly DashboardDefaultCandidate[],
): DashboardConfig {
  const unarchived = workspaceProjects.filter(project => !project.archivedAt);
  const active = unarchived.filter(project => project.status === "active");
  const tracked = active.length > 0 ? active : unarchived;

  return {
    projectIds: tracked.map(project => project.id),
    fields: [...DEFAULT_DASHBOARD_FIELDS],
    layout: "grid",
  };
}

/**
 * Cleans a saved or submitted dashboard configuration: silently drops projects
 * that no longer exist in the workspace, deduplicates project ids and fields,
 * and falls back to `"grid"` if the layout is unknown.
 */
export function sanitizeDashboardConfig(
  config: {
    projectIds?: readonly string[];
    fields?: readonly string[];
    layout?: string;
  },
  existingProjectIds: ReadonlySet<string>,
): DashboardConfig {
  const projectIds: string[] = [];
  const seenProjects = new Set<string>();
  for (const id of config.projectIds ?? []) {
    if (!existingProjectIds.has(id) || seenProjects.has(id)) continue;
    seenProjects.add(id);
    projectIds.push(id);
  }

  const fields: DashboardField[] = [];
  const seenFields = new Set<string>();
  for (const field of config.fields ?? []) {
    if (!DASHBOARD_FIELD_SET.has(field) || seenFields.has(field)) continue;
    seenFields.add(field);
    fields.push(field as DashboardField);
  }

  const layout: DashboardConfig["layout"] = config.layout === "list" ? "list" : "grid";
  return { projectIds, fields, layout };
}

export interface UpdateStaleness {
  isStale: boolean;
  ageDays: number | null;
  /** Compact relative age for a present update, e.g. `3h ago`, `4d ago`, `3w ago`. */
  ageLabel: string | null;
  /** Plain sentence-case staleness message when stale, e.g. `No update in 3 weeks`. */
  staleLabel: string | null;
}

export function getUpdateStaleness(
  lastUpdateAt: Date | string | null | undefined,
  options: { now?: Date; status?: ProjectStatus } = {},
): UpdateStaleness {
  const isCompleted = options.status === "completed";

  if (!lastUpdateAt) {
    return {
      isStale: !isCompleted,
      ageDays: null,
      ageLabel: null,
      staleLabel: isCompleted ? null : "No updates yet",
    };
  }

  const updated = lastUpdateAt instanceof Date ? lastUpdateAt : new Date(lastUpdateAt);
  if (Number.isNaN(updated.getTime())) {
    return {
      isStale: !isCompleted,
      ageDays: null,
      ageLabel: null,
      staleLabel: isCompleted ? null : "No updates yet",
    };
  }

  const now = options.now ?? new Date();
  const diffMs = Math.max(0, now.getTime() - updated.getTime());
  const diffMinutes = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);
  const ageDays = Math.floor(diffMs / 86_400_000);

  let ageLabel: string;
  if (diffMinutes < 1) {
    ageLabel = "Just now";
  } else if (diffMinutes < 60) {
    ageLabel = `${diffMinutes}m ago`;
  } else if (diffHours < 24) {
    ageLabel = `${diffHours}h ago`;
  } else if (ageDays < 14) {
    ageLabel = `${ageDays}d ago`;
  } else if (ageDays < 60) {
    ageLabel = `${Math.floor(ageDays / 7)}w ago`;
  } else {
    ageLabel = `${Math.floor(ageDays / 30)}mo ago`;
  }

  const isStale = !isCompleted && ageDays >= STALE_UPDATE_DAYS;
  let staleLabel: string | null = null;
  if (isStale) {
    if (ageDays >= 60) {
      const months = Math.floor(ageDays / 30);
      staleLabel = `No update in ${months} ${months === 1 ? "month" : "months"}`;
    } else {
      const weeks = Math.floor(ageDays / 7);
      staleLabel = `No update in ${weeks} ${weeks === 1 ? "week" : "weeks"}`;
    }
  }

  return { isStale, ageDays, ageLabel, staleLabel };
}

export interface ProjectProgress {
  done: number;
  total: number;
  percent: number;
}

export function computeProgress(done: number, total: number): ProjectProgress {
  const safeTotal = Math.max(0, Math.floor(total));
  const safeDone = Math.max(0, Math.min(safeTotal, Math.floor(done)));
  const percent = safeTotal > 0 ? Math.round((safeDone / safeTotal) * 100) : 0;
  return { done: safeDone, total: safeTotal, percent };
}

/** Returns a `YYYY-MM-DD` UTC calendar date offset by `daysAgo` days. */
export function getUtcDateDaysAgo(daysAgo: number, now = new Date()): string {
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo));
  return target.toISOString().slice(0, 10);
}

export function toIsoTimestamp(value: Date | string | number): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "number") {
    return new Date(value < 1e12 ? value * 1000 : value).toISOString();
  }
  return new Date(value).toISOString();
}

export interface ProjectRowLike {
  id: string;
  name: string;
  description: string | null;
  kind: ProjectKind;
  status: ProjectStatus;
  health: ProjectHealth;
  leadUserId: string | null;
  repoFullName: string | null;
  productionUrl: string | null;
  techStack: string[] | null;
  infrastructure: string[] | null;
  links: ProjectLink[] | null;
  targetDate: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export function mapProjectRow(row: ProjectRowLike, people: ReadonlyMap<string, Person>): Project {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    description: row.description,
    status: row.status,
    health: row.health,
    lead: row.leadUserId ? people.get(row.leadUserId) ?? null : null,
    repoFullName: row.repoFullName,
    productionUrl: row.productionUrl,
    techStack: Array.isArray(row.techStack) ? row.techStack : [],
    infrastructure: Array.isArray(row.infrastructure) ? row.infrastructure : [],
    links: Array.isArray(row.links) ? row.links : [],
    targetDate: row.targetDate,
    archivedAt: row.archivedAt ? toIsoTimestamp(row.archivedAt) : null,
    createdAt: toIsoTimestamp(row.createdAt),
    updatedAt: toIsoTimestamp(row.updatedAt),
  };
}

export interface ProjectUpdateRowLike {
  id: string;
  projectId: string;
  authorUserId: string | null;
  health: ProjectHealth;
  body: string;
  createdAt: Date;
}

export function mapProjectUpdateRow(
  row: ProjectUpdateRowLike,
  people: ReadonlyMap<string, Person>,
): ProjectUpdate {
  return {
    id: row.id,
    projectId: row.projectId,
    author: row.authorUserId ? people.get(row.authorUserId) ?? null : null,
    health: row.health,
    body: row.body,
    createdAt: toIsoTimestamp(row.createdAt),
  };
}
