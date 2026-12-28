<script setup lang="ts">
definePageMeta({
  middleware: ["redirect-authenticated"],
});

useSeoMeta({
  title: "SupaPoker — From request to merged code",
  description: "One organization, a workspace per team. Take work from request and triage through planning poker, sprints, pull requests, time tracking, and project dashboards.",
});

interface SampleBoardColumn {
  name: string;
  items: { ref: string; title: string; estimate: string; active?: boolean }[];
}

const boardColumns: SampleBoardColumn[] = [
  {
    name: "To do",
    items: [
      { ref: "OPS-45", title: "Export invoice CSV with tax breakdown", estimate: "2" },
    ],
  },
  {
    name: "In progress",
    items: [
      { ref: "OPS-42", title: "Retry failed billing webhooks", estimate: "5", active: true },
    ],
  },
  {
    name: "In review",
    items: [
      { ref: "OPS-41", title: "Guard duplicate seat invites", estimate: "3" },
    ],
  },
  {
    name: "Done",
    items: [
      { ref: "OPS-38", title: "Cache workspace pipeline counts", estimate: "1" },
    ],
  },
];

const samplePullRequests = [
  {
    number: "#184",
    branchPrefix: "fix/",
    branchRef: "ops-42",
    branchSuffix: "-webhook-retries",
    title: "Retry failed billing webhooks with backoff",
    review: "Approved",
    reviewTone: "success" as const,
    checks: "Checks passed",
    additions: "+142",
    deletions: "-28",
  },
  {
    number: "#182",
    branchPrefix: "feat/",
    branchRef: "ops-41",
    branchSuffix: "-invite-dedupe",
    title: "Prevent duplicate pending organization invites",
    review: "Awaiting review",
    reviewTone: "neutral" as const,
    checks: "Checks running",
    additions: "+64",
    deletions: "-11",
  },
  {
    number: "#179",
    branchPrefix: "perf/",
    branchRef: "ops-38",
    branchSuffix: "-pipeline-counts",
    title: "Batch pipeline stage count query",
    review: "Merged",
    reviewTone: "primary" as const,
    checks: "Checks passed",
    additions: "+38",
    deletions: "-52",
  },
];

const sampleTimeEntries = [
  { date: "Today", project: "Billing API", kind: "Project", itemRef: "OPS-42", note: "Exponential backoff queue and retry tests", duration: "1h 45m" },
  { date: "Today", project: "Marketing site", kind: "Asset", itemRef: "OPS-39", note: "Update changelog and deployment headers", duration: "45m" },
  { date: "Yesterday", project: "Billing API", kind: "Project", itemRef: "OPS-41", note: "Review seat invite edge cases", duration: "2h 10m" },
];

type SampleDashboardField = "status" | "health" | "lead" | "progress" | "pullRequests" | "time" | "techStack";

const dashboardFieldOptions: { key: SampleDashboardField; label: string }[] = [
  { key: "status", label: "Status" },
  { key: "health", label: "Health" },
  { key: "lead", label: "Lead" },
  { key: "progress", label: "Progress" },
  { key: "pullRequests", label: "Pull requests" },
  { key: "time", label: "Time" },
  { key: "techStack", label: "Tech stack" },
];

const activeDashboardFields = ref<SampleDashboardField[]>(["status", "health", "progress", "pullRequests", "time"]);
const dashboardLayout = ref<"list" | "grid">("list");

function toggleDashboardField(field: SampleDashboardField) {
  if (activeDashboardFields.value.includes(field)) {
    if (activeDashboardFields.value.length === 1) return;
    activeDashboardFields.value = activeDashboardFields.value.filter(item => item !== field);
  } else {
    activeDashboardFields.value = [...activeDashboardFields.value, field];
  }
}

const sampleProjects = [
  {
    name: "Billing API",
    kind: "Project",
    status: "Active",
    health: "On track",
    healthTone: "success" as const,
    lead: "Sarah M.",
    progress: "14/18",
    pullRequests: "2 open",
    time: "18h 20m",
    techStack: "TypeScript, Cloudflare Workers, D1",
  },
  {
    name: "Auth service",
    kind: "Project",
    status: "Active",
    health: "At risk",
    healthTone: "warning" as const,
    lead: "Alex K.",
    progress: "6/11",
    pullRequests: "1 open",
    time: "11h 05m",
    techStack: "Better Auth, SQLite",
  },
  {
    name: "Public docs",
    kind: "Asset",
    status: "Maintenance",
    health: "On track",
    healthTone: "success" as const,
    lead: "Jordan P.",
    progress: "9/9",
    pullRequests: "0 open",
    time: "3h 40m",
    techStack: "Nuxt, Markdown",
  },
];
</script>

<template>
  <div class="bg-default text-default">
    <!-- Hero + centrepiece workflow figure -->
    <section aria-labelledby="landing-title" class="mx-auto max-w-[75rem] px-4 pt-8 pb-16 sm:px-6 sm:pt-10 lg:px-8 lg:pt-10 lg:pb-20">
      <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div class="max-w-3xl space-y-4">
          <h1 id="landing-title" class="hero-title text-highlighted">
            From request to merged code.
          </h1>
          <p class="max-w-2xl text-base leading-relaxed text-muted">
            One organization, a workspace per team. SupaPoker runs the full flow—request, triage,
            backlog, planning poker, sprint board, and code review—with the real-time estimation
            table teams already enjoy.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3 lg:pb-0.5">
          <UButton
            to="/signup"
            size="lg"
            color="primary"
            trailing-icon="i-lucide-arrow-right"
            label="Create your account"
          />
          <UButton
            to="/login"
            size="lg"
            color="neutral"
            variant="outline"
            label="Log in"
          />
        </div>
      </div>

      <div class="mt-7 sm:mt-8">
        <LandingWorkflowFigure />
      </div>
    </section>

    <div class="landing-hairline mx-auto max-w-[75rem]" aria-hidden="true" />

    <!-- Section 1: Estimate together -->
    <section aria-labelledby="poker-heading" class="mx-auto max-w-[75rem] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div class="grid gap-6 lg:grid-cols-12 lg:items-end">
        <h2 id="poker-heading" class="display text-3xl text-highlighted sm:text-4xl lg:col-span-6 lg:text-[2.75rem]">
          Estimate together, straight from the backlog.
        </h2>
        <p class="text-sm leading-relaxed text-muted sm:text-base lg:col-span-6">
          Each workspace includes one live planning poker table. Pull accepted backlog items onto
          the table, vote blind with a standard or custom deck, reveal together, poke teammates who
          are still thinking, and write the estimate back to the work item.
        </p>
      </div>

      <div class="mt-10">
        <LandingRoomPreview />
      </div>
    </section>

    <div class="landing-hairline mx-auto max-w-[75rem]" aria-hidden="true" />

    <!-- Section 2: Sprint board and pull requests -->
    <section aria-labelledby="board-heading" class="mx-auto max-w-[75rem] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div class="grid gap-6 lg:grid-cols-12 lg:items-end">
        <h2 id="board-heading" class="display text-3xl text-highlighted sm:text-4xl lg:col-span-6 lg:text-[2.75rem]">
          One active sprint. Pull requests linked by branch.
        </h2>
        <p class="text-sm leading-relaxed text-muted sm:text-base lg:col-span-6">
          Commit estimated work to a single active sprint per workspace. Include the item reference
          in a GitHub branch name or pull request title and SupaPoker links the PR, review state,
          and check status automatically.
        </p>
      </div>

      <div class="mt-10 grid gap-6 lg:grid-cols-12">
        <!-- Sprint board figure -->
        <div class="flex flex-col border border-default bg-muted lg:col-span-6">
          <div class="flex items-center justify-between border-b border-default bg-elevated px-4 py-2.5 text-xs">
            <span class="text-highlighted">Sprint 14 · Board</span>
            <span class="font-mono text-dimmed">4 items · 11 pts</span>
          </div>
          <div class="grid flex-1 grid-cols-1 gap-px bg-(--ui-border) sm:grid-cols-2">
            <div v-for="col in boardColumns" :key="col.name" class="bg-muted p-4">
              <div class="flex items-center justify-between text-xs text-muted">
                <span>{{ col.name }}</span>
                <span class="font-mono text-dimmed">{{ col.items.length }}</span>
              </div>
              <div
                v-for="item in col.items"
                :key="item.ref"
                class="mt-3 border p-3"
                :class="item.active ? 'border-signal-500 bg-elevated' : 'border-default bg-default'"
              >
                <div class="flex items-center justify-between font-mono text-xs">
                  <span :class="item.active ? 'text-signal-400' : 'text-dimmed'">{{ item.ref }}</span>
                  <span class="text-dimmed">{{ item.estimate }}</span>
                </div>
                <p class="mt-1.5 text-xs leading-snug text-highlighted">{{ item.title }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- Pull requests figure -->
        <div class="border border-default bg-muted lg:col-span-6">
          <div class="flex items-center justify-between border-b border-default bg-elevated px-4 py-2.5 text-xs">
            <span class="text-highlighted">Code review · GitHub</span>
            <span class="font-mono text-dimmed">Matched by OPS-&#123;n&#125;</span>
          </div>
          <ul class="divide-y divide-default">
            <li v-for="pr in samplePullRequests" :key="pr.number" class="space-y-2 p-4">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="font-mono text-toned">
                  <span class="text-dimmed">{{ pr.number }}</span>
                  <span class="mx-2 text-dimmed" aria-hidden="true">·</span>
                  <span>{{ pr.branchPrefix }}</span><span class="text-signal-400">{{ pr.branchRef }}</span><span>{{ pr.branchSuffix }}</span>
                </span>
                <UBadge :color="pr.reviewTone" variant="subtle" size="sm">{{ pr.review }}</UBadge>
              </div>
              <p class="text-sm text-highlighted">{{ pr.title }}</p>
              <div class="flex items-center justify-between text-xs text-dimmed">
                <span>{{ pr.checks }}</span>
                <span class="font-mono">
                  <span class="text-success">{{ pr.additions }}</span>
                  <span class="mx-1">/</span>
                  <span class="text-error">{{ pr.deletions }}</span>
                </span>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <div class="landing-hairline mx-auto max-w-[75rem]" aria-hidden="true" />

    <!-- Section 3: Time against projects and assets -->
    <section aria-labelledby="time-heading" class="mx-auto max-w-[75rem] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div class="grid gap-6 lg:grid-cols-12 lg:items-end">
        <h2 id="time-heading" class="display text-3xl text-highlighted sm:text-4xl lg:col-span-6 lg:text-[2.75rem]">
          Track time against projects and assets.
        </h2>
        <p class="text-sm leading-relaxed text-muted sm:text-base lg:col-span-6">
          Run one active timer across your workspaces or record manual entries. Log hours against
          delivery projects and long-lived assets alike, tied to a specific work item whenever you
          need the trail.
        </p>
      </div>

      <div class="mt-10 border border-default bg-muted">
        <!-- Running timer strip -->
        <div class="flex flex-wrap items-center justify-between gap-4 border-b border-default bg-elevated px-4 py-3.5 sm:px-5">
          <div class="flex items-center gap-3 text-xs sm:text-sm">
            <span class="size-2 shrink-0 bg-signal-400" aria-hidden="true" />
            <span class="font-medium text-highlighted">Running timer</span>
            <span class="text-dimmed" aria-hidden="true">·</span>
            <span class="text-toned">Billing API</span>
            <span class="border border-default bg-default px-1.5 py-0.5 font-mono text-xs text-signal-400">OPS-42</span>
          </div>
          <div class="flex items-center gap-3">
            <span class="font-mono text-sm text-highlighted">00:42:18</span>
            <span class="border border-default bg-default px-2 py-1 text-xs text-muted">One timer per person</span>
          </div>
        </div>

        <!-- Logged entries table -->
        <div class="overflow-x-auto">
          <table class="w-full min-w-[36rem] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr class="border-b border-default text-xs text-dimmed">
                <th scope="col" class="px-4 py-2.5 font-normal sm:px-5">Date</th>
                <th scope="col" class="px-4 py-2.5 font-normal">Target</th>
                <th scope="col" class="px-4 py-2.5 font-normal">Item</th>
                <th scope="col" class="px-4 py-2.5 font-normal">Note</th>
                <th scope="col" class="px-4 py-2.5 text-right font-normal sm:px-5">Duration</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-muted">
              <tr v-for="entry in sampleTimeEntries" :key="`${entry.date}-${entry.itemRef}`">
                <td class="whitespace-nowrap px-4 py-3 font-mono text-xs text-dimmed sm:px-5">{{ entry.date }}</td>
                <td class="whitespace-nowrap px-4 py-3">
                  <span class="text-highlighted">{{ entry.project }}</span>
                  <span class="ms-2 border border-default bg-elevated px-1.5 py-0.5 text-[11px] text-muted">{{ entry.kind }}</span>
                </td>
                <td class="whitespace-nowrap px-4 py-3 font-mono text-xs text-signal-400">{{ entry.itemRef }}</td>
                <td class="px-4 py-3 text-muted">{{ entry.note }}</td>
                <td class="whitespace-nowrap px-4 py-3 text-right font-mono text-highlighted sm:px-5">{{ entry.duration }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <div class="landing-hairline mx-auto max-w-[75rem]" aria-hidden="true" />

    <!-- Section 4: The project dashboard -->
    <section aria-labelledby="dashboard-heading" class="mx-auto max-w-[75rem] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div class="grid gap-6 lg:grid-cols-12 lg:items-end">
        <h2 id="dashboard-heading" class="display text-3xl text-highlighted sm:text-4xl lg:col-span-6 lg:text-[2.75rem]">
          A project dashboard with only the fields you read.
        </h2>
        <p class="text-sm leading-relaxed text-muted sm:text-base lg:col-span-6">
          Choose which projects and assets belong on your workspace dashboard, toggle the metadata
          fields you care about—status, health, lead, progress, pull requests, logged time, or tech
          stack—and switch between list and grid layouts.
        </p>
      </div>

      <div class="mt-10 border border-default bg-muted">
        <!-- Controls bar -->
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default bg-elevated px-4 py-3">
          <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Toggle sample dashboard fields">
            <button
              v-for="field in dashboardFieldOptions"
              :key="field.key"
              type="button"
              :aria-pressed="activeDashboardFields.includes(field.key)"
              class="border px-2.5 py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              :class="activeDashboardFields.includes(field.key)
                ? 'border-signal-500 bg-default text-signal-400'
                : 'border-default bg-muted text-muted hover:text-highlighted'"
              @click="toggleDashboardField(field.key)"
            >
              {{ field.label }}
            </button>
          </div>

          <div class="flex items-center border border-default bg-default" role="group" aria-label="Dashboard layout">
            <button
              type="button"
              :aria-pressed="dashboardLayout === 'list'"
              aria-label="List view"
              class="flex items-center gap-1.5 px-2.5 py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-primary"
              :class="dashboardLayout === 'list' ? 'bg-elevated text-signal-400' : 'text-muted hover:text-highlighted'"
              @click="dashboardLayout = 'list'"
            >
              <UIcon name="i-lucide-list" class="size-3.5" aria-hidden="true" />
              <span>List</span>
            </button>
            <button
              type="button"
              :aria-pressed="dashboardLayout === 'grid'"
              aria-label="Grid view"
              class="flex items-center gap-1.5 border-l border-default px-2.5 py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-primary"
              :class="dashboardLayout === 'grid' ? 'bg-elevated text-signal-400' : 'text-muted hover:text-highlighted'"
              @click="dashboardLayout = 'grid'"
            >
              <UIcon name="i-lucide-layout-grid" class="size-3.5" aria-hidden="true" />
              <span>Grid</span>
            </button>
          </div>
        </div>

        <!-- List view -->
        <div v-if="dashboardLayout === 'list'" class="overflow-x-auto">
          <table class="w-full min-w-[36rem] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr class="border-b border-default text-xs text-dimmed">
                <th scope="col" class="px-4 py-2.5 font-normal sm:px-5">Project</th>
                <th v-if="activeDashboardFields.includes('status')" scope="col" class="px-4 py-2.5 font-normal">Status</th>
                <th v-if="activeDashboardFields.includes('health')" scope="col" class="px-4 py-2.5 font-normal">Health</th>
                <th v-if="activeDashboardFields.includes('lead')" scope="col" class="px-4 py-2.5 font-normal">Lead</th>
                <th v-if="activeDashboardFields.includes('progress')" scope="col" class="px-4 py-2.5 font-normal">Progress</th>
                <th v-if="activeDashboardFields.includes('pullRequests')" scope="col" class="px-4 py-2.5 font-normal">Pull requests</th>
                <th v-if="activeDashboardFields.includes('time')" scope="col" class="px-4 py-2.5 font-normal">Time</th>
                <th v-if="activeDashboardFields.includes('techStack')" scope="col" class="px-4 py-2.5 font-normal">Tech stack</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-muted">
              <tr v-for="project in sampleProjects" :key="project.name">
                <td class="whitespace-nowrap px-4 py-3 sm:px-5">
                  <span class="font-medium text-highlighted">{{ project.name }}</span>
                  <span class="ms-2 border border-default bg-elevated px-1.5 py-0.5 text-[11px] text-muted">{{ project.kind }}</span>
                </td>
                <td v-if="activeDashboardFields.includes('status')" class="whitespace-nowrap px-4 py-3 text-toned">{{ project.status }}</td>
                <td v-if="activeDashboardFields.includes('health')" class="whitespace-nowrap px-4 py-3">
                  <UBadge :color="project.healthTone" variant="subtle" size="sm">{{ project.health }}</UBadge>
                </td>
                <td v-if="activeDashboardFields.includes('lead')" class="whitespace-nowrap px-4 py-3 text-toned">{{ project.lead }}</td>
                <td v-if="activeDashboardFields.includes('progress')" class="whitespace-nowrap px-4 py-3 font-mono text-xs text-toned">{{ project.progress }}</td>
                <td v-if="activeDashboardFields.includes('pullRequests')" class="whitespace-nowrap px-4 py-3 font-mono text-xs text-toned">{{ project.pullRequests }}</td>
                <td v-if="activeDashboardFields.includes('time')" class="whitespace-nowrap px-4 py-3 font-mono text-xs text-highlighted">{{ project.time }}</td>
                <td v-if="activeDashboardFields.includes('techStack')" class="px-4 py-3 text-xs text-muted">{{ project.techStack }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Grid view -->
        <div v-else class="grid divide-y divide-default md:grid-cols-3 md:divide-x md:divide-y-0">
          <div v-for="project in sampleProjects" :key="project.name" class="space-y-4 p-5">
            <div class="flex items-start justify-between gap-2">
              <div>
                <p class="font-medium text-highlighted">{{ project.name }}</p>
                <p class="mt-0.5 text-xs text-dimmed">{{ project.kind }}</p>
              </div>
              <UBadge v-if="activeDashboardFields.includes('health')" :color="project.healthTone" variant="subtle" size="sm">
                {{ project.health }}
              </UBadge>
            </div>

            <dl class="divide-y divide-muted border-t border-default text-xs">
              <div v-if="activeDashboardFields.includes('status')" class="flex justify-between py-2">
                <dt class="text-dimmed">Status</dt>
                <dd class="text-toned">{{ project.status }}</dd>
              </div>
              <div v-if="activeDashboardFields.includes('lead')" class="flex justify-between py-2">
                <dt class="text-dimmed">Lead</dt>
                <dd class="text-toned">{{ project.lead }}</dd>
              </div>
              <div v-if="activeDashboardFields.includes('progress')" class="flex justify-between py-2">
                <dt class="text-dimmed">Progress</dt>
                <dd class="font-mono text-toned">{{ project.progress }}</dd>
              </div>
              <div v-if="activeDashboardFields.includes('pullRequests')" class="flex justify-between py-2">
                <dt class="text-dimmed">Pull requests</dt>
                <dd class="font-mono text-toned">{{ project.pullRequests }}</dd>
              </div>
              <div v-if="activeDashboardFields.includes('time')" class="flex justify-between py-2">
                <dt class="text-dimmed">Time</dt>
                <dd class="font-mono text-highlighted">{{ project.time }}</dd>
              </div>
              <div v-if="activeDashboardFields.includes('techStack')" class="flex justify-between gap-4 py-2">
                <dt class="text-dimmed">Tech stack</dt>
                <dd class="text-right text-muted">{{ project.techStack }}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>

    <div class="landing-hairline mx-auto max-w-[75rem]" aria-hidden="true" />

    <!-- Closing CTA -->
    <section aria-labelledby="cta-heading" class="mx-auto max-w-[75rem] px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div class="dotted flex flex-col gap-6 border border-default bg-muted px-6 py-12 sm:px-10 sm:py-16 lg:flex-row lg:items-end lg:justify-between">
        <div class="max-w-xl space-y-3">
          <h2 id="cta-heading" class="display text-3xl text-highlighted sm:text-4xl lg:text-[2.75rem]">
            One organization. Every team in flow.
          </h2>
          <p class="text-sm leading-relaxed text-muted sm:text-base">
            Create your account, name your organization, and set up a workspace for each team.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <UButton
            to="/signup"
            size="lg"
            color="primary"
            trailing-icon="i-lucide-arrow-right"
            label="Create your account"
          />
          <UButton
            to="/login"
            size="lg"
            color="neutral"
            variant="outline"
            label="Log in"
          />
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.hero-title {
  font-size: clamp(2.65rem, 6.2vw, 5.25rem);
  font-weight: 400;
  line-height: 1.025;
  letter-spacing: -0.065em;
  text-wrap: balance;
}

.landing-hairline {
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    var(--ui-border-accented) 16%,
    var(--ui-border-accented) 84%,
    transparent
  );
}
</style>
