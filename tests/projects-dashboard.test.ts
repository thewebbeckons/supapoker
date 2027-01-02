import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDefaultDashboardConfig,
  computeProgress,
  DEFAULT_DASHBOARD_FIELDS,
  getUpdateStaleness,
  getUtcDateDaysAgo,
  isValidIsoDate,
  MAX_INFRASTRUCTURE_TAGS,
  MAX_PROJECT_LINKS,
  MAX_TECH_STACK_TAGS,
  normalizeHttpUrl,
  normalizeProjectLinks,
  normalizeTags,
  parseRepoFullName,
  sanitizeDashboardConfig,
} from "../server/utils/projects.ts";

test("parseRepoFullName accepts owner/name and github.com URLs and lowercases them", () => {
  assert.equal(parseRepoFullName("Acme/Supa-Poker"), "acme/supa-poker");
  assert.equal(parseRepoFullName("  Org-1/Repo.Name_2  "), "org-1/repo.name_2");
  assert.equal(parseRepoFullName("https://github.com/Acme/Supa-Poker"), "acme/supa-poker");
  assert.equal(parseRepoFullName("https://www.github.com/Acme/Supa-Poker/"), "acme/supa-poker");
  assert.equal(parseRepoFullName("http://github.com/Acme/Supa-Poker.git"), "acme/supa-poker");
  assert.equal(parseRepoFullName("github.com/Acme/Supa-Poker"), "acme/supa-poker");
});

test("parseRepoFullName rejects non-github URLs, extra segments, and unsafe strings", () => {
  assert.equal(parseRepoFullName(""), null);
  assert.equal(parseRepoFullName("only-owner"), null);
  assert.equal(parseRepoFullName("owner/repo/extra"), null);
  assert.equal(parseRepoFullName("https://gitlab.com/acme/repo"), null);
  assert.equal(parseRepoFullName("https://github.com/acme/repo/issues/1"), null);
  assert.equal(parseRepoFullName("https://github.com/acme/repo?tab=readme"), null);
  assert.equal(parseRepoFullName("https://user:pass@github.com/acme/repo"), null);
  assert.equal(parseRepoFullName("javascript:alert(1)/repo"), null);
  assert.equal(parseRepoFullName("acme/.."), null);
  assert.equal(parseRepoFullName("-bad/repo"), null);
});

test("normalizeHttpUrl accepts http and https and rejects unsafe schemes", () => {
  assert.equal(normalizeHttpUrl("https://app.example.com/status"), "https://app.example.com/status");
  assert.equal(normalizeHttpUrl("  http://localhost:8806/docs  "), "http://localhost:8806/docs");
  assert.equal(normalizeHttpUrl("javascript:alert(1)"), null);
  assert.equal(normalizeHttpUrl("JAVASCRIPT:alert(1)"), null);
  assert.equal(normalizeHttpUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(normalizeHttpUrl("vbscript:msgbox(1)"), null);
  assert.equal(normalizeHttpUrl("file:///etc/passwd"), null);
  assert.equal(normalizeHttpUrl("ftp://example.com/file"), null);
  assert.equal(normalizeHttpUrl("/relative/path"), null);
  assert.equal(normalizeHttpUrl("https://example.com/\nfoo"), null);
  assert.equal(normalizeHttpUrl(""), null);
});

test("normalizeTags deduplicates case-insensitively and enforces limits", () => {
  assert.deepEqual(normalizeTags(["Nuxt", " nuxt ", "D1", ""], MAX_TECH_STACK_TAGS), {
    ok: true,
    tags: ["Nuxt", "D1"],
  });

  const twentyOne = Array.from({ length: 21 }, (_, i) => `tag-${i + 1}`);
  const result = normalizeTags(twentyOne, MAX_INFRASTRUCTURE_TAGS);
  assert.equal(result.ok, false);
});

test("normalizeProjectLinks validates http(s) URLs and enforces max 10 links", () => {
  const valid = normalizeProjectLinks([
    { label: "Runbook", url: "https://docs.example.com/runbook" },
    { label: "Staging", url: "http://staging.example.com" },
  ]);
  assert.equal(valid.ok, true);

  const badUrl = normalizeProjectLinks([
    { label: "Evil", url: "javascript:void(0)" },
  ]);
  assert.equal(badUrl.ok, false);

  const eleven = Array.from({ length: MAX_PROJECT_LINKS + 1 }, (_, i) => ({
    label: `Link ${i + 1}`,
    url: `https://example.com/${i + 1}`,
  }));
  assert.equal(normalizeProjectLinks(eleven).ok, false);
});

test("isValidIsoDate validates real calendar dates", () => {
  assert.equal(isValidIsoDate("2026-06-15"), true);
  assert.equal(isValidIsoDate("2024-02-29"), true);
  assert.equal(isValidIsoDate("2026-02-29"), false);
  assert.equal(isValidIsoDate("2026-13-01"), false);
  assert.equal(isValidIsoDate("not-a-date"), false);
});

test("buildDefaultDashboardConfig selects active unarchived projects or falls back to unarchived", () => {
  const mixed = buildDefaultDashboardConfig([
    { id: "p1", status: "planned", archivedAt: null },
    { id: "p2", status: "active", archivedAt: null },
    { id: "p3", status: "active", archivedAt: new Date() },
    { id: "p4", status: "maintenance", archivedAt: null },
  ]);
  assert.deepEqual(mixed, {
    projectIds: ["p2"],
    fields: [...DEFAULT_DASHBOARD_FIELDS],
    layout: "grid",
  });

  const noActive = buildDefaultDashboardConfig([
    { id: "p1", status: "planned", archivedAt: null },
    { id: "p2", status: "paused", archivedAt: null },
    { id: "p3", status: "planned", archivedAt: new Date() },
  ]);
  assert.deepEqual(noActive.projectIds, ["p1", "p2"]);
});

test("sanitizeDashboardConfig silently drops missing projects and deduplicates ids and fields", () => {
  const existing = new Set(["p1", "p3"]);
  const cleaned = sanitizeDashboardConfig(
    {
      projectIds: ["p3", "deleted-id", "p1", "p3", "other-ws-project"],
      fields: ["status", "lead", "status", "not-a-field", "progress"],
      layout: "list",
    },
    existing,
  );
  assert.deepEqual(cleaned, {
    projectIds: ["p3", "p1"],
    fields: ["status", "lead", "progress"],
    layout: "list",
  });

  const invalidLayout = sanitizeDashboardConfig({ projectIds: [], fields: [], layout: "masonry" }, existing);
  assert.equal(invalidLayout.layout, "grid");
});

test("getUpdateStaleness reports fresh ages and visible staleness messages", () => {
  const now = new Date("2026-06-30T12:00:00.000Z");

  assert.deepEqual(getUpdateStaleness(null, { now }), {
    isStale: true,
    ageDays: null,
    ageLabel: null,
    staleLabel: "No updates yet",
  });

  assert.deepEqual(getUpdateStaleness(null, { now, status: "completed" }), {
    isStale: false,
    ageDays: null,
    ageLabel: null,
    staleLabel: null,
  });

  assert.deepEqual(getUpdateStaleness("2026-06-30T09:00:00.000Z", { now }), {
    isStale: false,
    ageDays: 0,
    ageLabel: "3h ago",
    staleLabel: null,
  });

  assert.deepEqual(getUpdateStaleness("2026-06-25T12:00:00.000Z", { now }), {
    isStale: false,
    ageDays: 5,
    ageLabel: "5d ago",
    staleLabel: null,
  });

  assert.deepEqual(getUpdateStaleness("2026-06-09T12:00:00.000Z", { now }), {
    isStale: true,
    ageDays: 21,
    ageLabel: "3w ago",
    staleLabel: "No update in 3 weeks",
  });

  assert.deepEqual(getUpdateStaleness("2026-04-20T12:00:00.000Z", { now }), {
    isStale: true,
    ageDays: 71,
    ageLabel: "2mo ago",
    staleLabel: "No update in 2 months",
  });

  assert.deepEqual(getUpdateStaleness("2026-06-09T12:00:00.000Z", { now, status: "completed" }), {
    isStale: false,
    ageDays: 21,
    ageLabel: "3w ago",
    staleLabel: null,
  });
});

test("computeProgress and getUtcDateDaysAgo compute bounds accurately", () => {
  assert.deepEqual(computeProgress(0, 0), { done: 0, total: 0, percent: 0 });
  assert.deepEqual(computeProgress(3, 4), { done: 3, total: 4, percent: 75 });
  assert.deepEqual(computeProgress(10, 8), { done: 8, total: 8, percent: 100 });
  assert.equal(getUtcDateDaysAgo(6, new Date("2026-06-10T15:30:00.000Z")), "2026-06-04");
});
