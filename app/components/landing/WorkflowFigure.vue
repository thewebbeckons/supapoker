<script setup lang="ts">
interface WorkflowStage {
  key: "request" | "triage" | "backlog" | "poker" | "sprint" | "review";
  label: string;
  icon: string;
  statusLabel: string;
  statusTone: "warning" | "neutral" | "primary" | "info" | "success";
  project: string;
  estimate: string;
  sprint: string;
  pullRequest: string;
  changedField: "status" | "project" | "estimate" | "sprint" | "pullRequest";
  summary: string;
  activity: string;
}

const stages: WorkflowStage[] = [
  {
    key: "request",
    label: "Request",
    icon: "i-lucide-square-pen",
    statusLabel: "Triage",
    statusTone: "warning",
    project: "Unassigned",
    estimate: "—",
    sprint: "—",
    pullRequest: "—",
    changedField: "status",
    summary: "A requester submits work into the workspace intake form. Every new item starts in triage with a permanent reference.",
    activity: "Mia Chen submitted OPS-42",
  },
  {
    key: "triage",
    label: "Triage",
    icon: "i-lucide-inbox",
    statusLabel: "Triage",
    statusTone: "warning",
    project: "Billing API",
    estimate: "—",
    sprint: "—",
    pullRequest: "—",
    changedField: "project",
    summary: "The team links it to a project, sets priority, and either accepts it to the backlog or declines it with a reason.",
    activity: "Sarah assigned project Billing API",
  },
  {
    key: "backlog",
    label: "Backlog",
    icon: "i-lucide-layers",
    statusLabel: "Backlog",
    statusTone: "neutral",
    project: "Billing API",
    estimate: "—",
    sprint: "—",
    pullRequest: "—",
    changedField: "status",
    summary: "Accepted items sit in one ordered backlog. Nothing moves into a sprint until the team is ready to size and commit to it.",
    activity: "Status moved Triage → Backlog",
  },
  {
    key: "poker",
    label: "Poker",
    icon: "i-lucide-spade",
    statusLabel: "Backlog",
    statusTone: "neutral",
    project: "Billing API",
    estimate: "5",
    sprint: "—",
    pullRequest: "—",
    changedField: "estimate",
    summary: "Estimate straight on the workspace poker table. Votes stay hidden until reveal, then the agreed number saves back to OPS-42.",
    activity: "Estimate set to 5 from poker table",
  },
  {
    key: "sprint",
    label: "Sprint",
    icon: "i-lucide-square-kanban",
    statusLabel: "In progress",
    statusTone: "primary",
    project: "Billing API",
    estimate: "5",
    sprint: "Sprint 14",
    pullRequest: "—",
    changedField: "sprint",
    summary: "One active sprint per workspace keeps focus tight. Move OPS-42 across To do, In progress, In review, and Done.",
    activity: "Added to Sprint 14 · In progress",
  },
  {
    key: "review",
    label: "Review",
    icon: "i-lucide-git-pull-request",
    statusLabel: "Done",
    statusTone: "success",
    project: "Billing API",
    estimate: "5",
    sprint: "Sprint 14",
    pullRequest: "#184 merged",
    changedField: "pullRequest",
    summary: "Mention OPS-42 in a branch name or pull request title. SupaPoker links the GitHub PR with review and check state until merge.",
    activity: "PR #184 merged · Status moved to Done",
  },
];

const activeIndex = ref(0);
const activeStage = computed(() => stages[activeIndex.value]!);
const tabRefs = ref<(HTMLButtonElement | null)[]>([]);

const progressPercent = computed(() => (activeIndex.value / (stages.length - 1)) * 100);

function selectStage(index: number) {
  activeIndex.value = index;
}

function onTabKeydown(event: KeyboardEvent, index: number) {
  let nextIndex: number | null = null;
  if (event.key === "ArrowRight") nextIndex = (index + 1) % stages.length;
  else if (event.key === "ArrowLeft") nextIndex = (index - 1 + stages.length) % stages.length;
  else if (event.key === "Home") nextIndex = 0;
  else if (event.key === "End") nextIndex = stages.length - 1;

  if (nextIndex === null) return;
  event.preventDefault();
  activeIndex.value = nextIndex;
  tabRefs.value[nextIndex]?.focus();
}

const pokerVotes = [
  { name: "Sarah", value: "5" },
  { name: "Alex", value: "5" },
  { name: "Jordan", value: "8" },
  { name: "Casey", value: "3" },
];

const sprintColumns = [
  { label: "To do", items: [{ ref: "OPS-45", est: "2", active: false }] },
  { label: "In progress", items: [{ ref: "OPS-42", est: "5", active: true }] },
  { label: "In review", items: [{ ref: "OPS-41", est: "3", active: false }] },
  { label: "Done", items: [{ ref: "OPS-38", est: "1", active: false }] },
];
</script>

<template>
  <figure class="border border-default bg-muted" aria-label="Interactive diagram of a work item travelling through SupaPoker">
    <!-- Top context bar -->
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-elevated px-4 py-2.5 text-xs">
      <div class="flex items-center gap-2 text-muted">
        <span class="text-highlighted">Acme Corp</span>
        <span class="text-dimmed" aria-hidden="true">/</span>
        <span>Platform</span>
        <span class="border border-default bg-default px-1.5 py-0.5 font-mono text-[11px] text-signal-400">OPS</span>
      </div>
      <div class="flex items-center gap-3 text-dimmed">
        <span class="font-mono">1 work item · 6 stages</span>
        <span class="hidden sm:inline">Sample workflow</span>
      </div>
    </div>

    <!-- Stage rail -->
    <div class="relative border-b border-default bg-default px-3 py-3 sm:px-6 sm:py-3.5">
      <!-- Desktop thin SVG conduit connecting all six stage nodes -->
      <svg
        class="pointer-events-none absolute top-[1.9rem] left-[calc(100%/12)] hidden h-0.5 w-[calc(100%*5/6)] md:block"
        preserveAspectRatio="none"
        viewBox="0 0 100 2"
        aria-hidden="true"
      >
        <line x1="0" y1="1" x2="100" y2="1" stroke="var(--ui-border-accented)" stroke-width="1" vector-effect="non-scaling-stroke" />
        <line
          x1="0"
          y1="1"
          :x2="progressPercent"
          y2="1"
          stroke="var(--color-signal-500)"
          stroke-width="1.5"
          vector-effect="non-scaling-stroke"
          class="workflow-trace"
        />
      </svg>

      <div
        role="tablist"
        aria-label="Workflow stages"
        class="relative z-1 grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-6 md:gap-2"
      >
        <button
          v-for="(stage, index) in stages"
          :id="`workflow-tab-${stage.key}`"
          :key="stage.key"
          :ref="(el) => { tabRefs[index] = el as HTMLButtonElement | null }"
          type="button"
          role="tab"
          :aria-selected="activeIndex === index"
          :aria-controls="`workflow-panel-${stage.key}`"
          :tabindex="activeIndex === index ? 0 : -1"
          class="group flex items-center gap-2.5 border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:flex-col md:items-center md:gap-2 md:border-transparent md:bg-transparent md:px-2 md:py-1 md:text-center"
          :class="[
            activeIndex === index
              ? 'border-signal-500 bg-elevated text-highlighted md:border-transparent md:bg-transparent'
              : index < activeIndex
                ? 'border-default bg-muted text-toned hover:border-accented md:border-transparent md:bg-transparent'
                : 'border-muted bg-default text-muted hover:border-default hover:text-toned md:border-transparent md:bg-transparent',
          ]"
          @click="selectStage(index)"
          @keydown="onTabKeydown($event, index)"
        >
          <span
            class="flex size-7 shrink-0 items-center justify-center border bg-default transition-colors"
            :class="[
              activeIndex === index
                ? 'border-signal-400 text-signal-400'
                : index < activeIndex
                  ? 'border-signal-700 text-signal-300'
                  : 'border-accented text-dimmed group-hover:border-highlighted group-hover:text-toned',
            ]"
          >
            <UIcon :name="stage.icon" class="size-3.5" aria-hidden="true" />
          </span>
          <span class="min-w-0">
            <span class="block font-mono text-[11px] leading-none" :class="activeIndex === index ? 'text-signal-400' : 'text-dimmed'">
              0{{ index + 1 }}
            </span>
            <span class="mt-0.5 block truncate text-xs font-medium sm:text-sm" :class="activeIndex === index ? 'text-highlighted' : 'text-muted group-hover:text-highlighted'">
              {{ stage.label }}
            </span>
          </span>
        </button>
      </div>
    </div>

    <!-- Stage detail inspector -->
    <div
      :id="`workflow-panel-${activeStage.key}`"
      role="tabpanel"
      :aria-labelledby="`workflow-tab-${activeStage.key}`"
      class="grid divide-y divide-default lg:grid-cols-[21rem_minmax(0,1fr)] lg:divide-x lg:divide-y-0"
    >
      <!-- Left: The single work item row evolving -->
      <div class="flex flex-col justify-between bg-muted p-4 sm:p-5">
        <div class="space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono text-xs text-signal-400">OPS-42</span>
            <UBadge :color="activeStage.statusTone" variant="subtle" size="sm">
              {{ activeStage.statusLabel }}
            </UBadge>
          </div>

          <p class="text-base font-medium leading-snug text-highlighted">
            Retry failed billing webhooks with exponential backoff
          </p>

          <dl class="divide-y divide-muted border-y border-default text-xs">
            <div class="flex items-center justify-between py-2">
              <dt class="text-dimmed">Project</dt>
              <dd :class="activeStage.changedField === 'project' ? 'text-signal-400 font-medium' : 'text-toned'">
                {{ activeStage.project }}
              </dd>
            </div>
            <div class="flex items-center justify-between py-2">
              <dt class="text-dimmed">Estimate</dt>
              <dd class="font-mono" :class="activeStage.changedField === 'estimate' ? 'text-signal-400 font-medium' : 'text-toned'">
                {{ activeStage.estimate }}
              </dd>
            </div>
            <div class="flex items-center justify-between py-2">
              <dt class="text-dimmed">Sprint</dt>
              <dd :class="activeStage.changedField === 'sprint' ? 'text-signal-400 font-medium' : 'text-toned'">
                {{ activeStage.sprint }}
              </dd>
            </div>
            <div class="flex items-center justify-between py-2">
              <dt class="text-dimmed">Pull request</dt>
              <dd class="font-mono" :class="activeStage.changedField === 'pullRequest' ? 'text-signal-400 font-medium' : 'text-toned'">
                {{ activeStage.pullRequest }}
              </dd>
            </div>
          </dl>
        </div>

        <p class="mt-4 flex items-center gap-2 font-mono text-[11px] text-muted">
          <span class="size-1.5 shrink-0 bg-signal-400" aria-hidden="true" />
          <span class="truncate">{{ activeStage.activity }}</span>
        </p>
      </div>

      <!-- Right: Stage schematic drawn in thin hairlines -->
      <div class="dotted flex min-h-[14.5rem] flex-col justify-between bg-default p-4 sm:p-5">
        <p class="max-w-xl text-sm leading-relaxed text-muted">
          {{ activeStage.summary }}
        </p>

        <div class="mt-4">
          <!-- Stage 1: Request -->
          <div v-if="activeStage.key === 'request'" class="border border-default bg-muted">
            <div class="flex items-center justify-between border-b border-default px-4 py-2.5 text-xs">
              <span class="text-highlighted">New request</span>
              <span class="font-mono text-dimmed">Role: requester</span>
            </div>
            <div class="grid gap-3 p-4 text-xs sm:grid-cols-3">
              <div class="border border-default bg-elevated p-3 sm:col-span-2">
                <span class="text-dimmed">Summary</span>
                <p class="mt-1 text-highlighted">Webhook deliveries drop after transient 502s from payment provider.</p>
              </div>
              <div class="space-y-2 border border-default bg-elevated p-3">
                <div class="flex items-center justify-between">
                  <span class="text-dimmed">Type</span>
                  <span class="text-toned">Bug</span>
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-dimmed">Priority</span>
                  <span class="text-warning">High</span>
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-dimmed">From</span>
                  <span class="text-toned">Mia Chen</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Stage 2: Triage -->
          <div v-else-if="activeStage.key === 'triage'" class="border border-default bg-muted">
            <div class="flex items-center justify-between border-b border-default px-4 py-2.5 text-xs">
              <span class="text-highlighted">Triage queue</span>
              <span class="font-mono text-dimmed">1 awaiting review</span>
            </div>
            <div class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div class="min-w-0 space-y-1">
                <div class="flex items-center gap-2 text-xs">
                  <span class="font-mono text-signal-400">OPS-42</span>
                  <span class="border border-default bg-elevated px-1.5 py-0.5 text-toned">Billing API</span>
                  <span class="text-warning">High</span>
                </div>
                <p class="truncate text-sm text-highlighted">Retry failed billing webhooks with exponential backoff</p>
              </div>
              <div class="flex shrink-0 items-center gap-2 text-xs">
                <span class="border border-signal-500 bg-elevated px-2.5 py-1.5 font-medium text-signal-400">Accept to backlog</span>
                <span class="border border-default px-2.5 py-1.5 text-dimmed">Decline</span>
              </div>
            </div>
          </div>

          <!-- Stage 3: Backlog -->
          <div v-else-if="activeStage.key === 'backlog'" class="border border-default bg-muted">
            <div class="flex items-center justify-between border-b border-default px-4 py-2.5 text-xs">
              <span class="text-highlighted">Workspace backlog</span>
              <span class="font-mono text-dimmed">3 ready items</span>
            </div>
            <ul class="divide-y divide-muted text-xs">
              <li class="flex items-center gap-3 bg-elevated px-4 py-2.5">
                <span class="font-mono text-signal-400">OPS-42</span>
                <span class="truncate text-highlighted">Retry failed billing webhooks with exponential backoff</span>
                <span class="ms-auto shrink-0 font-mono text-dimmed">Unestimated</span>
              </li>
              <li class="flex items-center gap-3 px-4 py-2.5 text-muted">
                <span class="font-mono text-dimmed">OPS-45</span>
                <span class="truncate">Export invoice CSV with tax breakdown</span>
                <span class="ms-auto shrink-0 font-mono text-dimmed">2</span>
              </li>
              <li class="flex items-center gap-3 px-4 py-2.5 text-muted">
                <span class="font-mono text-dimmed">OPS-48</span>
                <span class="truncate">Rotate webhook signing secret without downtime</span>
                <span class="ms-auto shrink-0 font-mono text-dimmed">3</span>
              </li>
            </ul>
          </div>

          <!-- Stage 4: Planning poker -->
          <div v-else-if="activeStage.key === 'poker'" class="border border-default bg-muted">
            <div class="flex items-center justify-between border-b border-default px-4 py-2.5 text-xs">
              <span class="text-highlighted">Planning poker table</span>
              <span class="font-mono text-signal-400">Votes revealed · Estimate 5</span>
            </div>
            <div class="grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-4">
              <div
                v-for="vote in pokerVotes"
                :key="vote.name"
                class="flex flex-col items-center justify-between border px-3 py-3 text-center"
                :class="vote.value === '5' ? 'border-signal-500 bg-elevated' : 'border-default bg-default'"
              >
                <span class="text-xs text-muted">{{ vote.name }}</span>
                <span class="mt-2 font-mono text-2xl font-normal" :class="vote.value === '5' ? 'text-signal-400' : 'text-highlighted'">
                  {{ vote.value }}
                </span>
              </div>
            </div>
          </div>

          <!-- Stage 5: Sprint board -->
          <div v-else-if="activeStage.key === 'sprint'" class="border border-default bg-muted">
            <div class="flex items-center justify-between border-b border-default px-4 py-2.5 text-xs">
              <span class="text-highlighted">Sprint 14</span>
              <span class="font-mono text-dimmed">Active sprint</span>
            </div>
            <div class="grid grid-cols-2 divide-x divide-y divide-default sm:grid-cols-4 sm:divide-y-0">
              <div v-for="col in sprintColumns" :key="col.label" class="p-3">
                <div class="flex items-center justify-between text-[11px] text-dimmed">
                  <span>{{ col.label }}</span>
                  <span class="font-mono">{{ col.items.length }}</span>
                </div>
                <div
                  v-for="item in col.items"
                  :key="item.ref"
                  class="mt-2.5 flex items-center justify-between border px-2 py-2 font-mono text-xs"
                  :class="item.active ? 'border-signal-500 bg-elevated text-signal-400' : 'border-default bg-default text-muted'"
                >
                  <span>{{ item.ref }}</span>
                  <span class="text-[11px] text-dimmed">{{ item.est }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Stage 6: Code review -->
          <div v-else class="border border-default bg-muted">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default px-4 py-2.5 text-xs">
              <span class="font-mono text-highlighted">
                fix/<span class="text-signal-400">ops-42</span>-webhook-retries
              </span>
              <span class="font-mono text-success">Merged · #184</span>
            </div>
            <div class="grid gap-3 p-4 text-xs sm:grid-cols-3">
              <div class="border border-default bg-elevated p-3">
                <span class="text-dimmed">Review</span>
                <p class="mt-1 flex items-center gap-1.5 text-highlighted">
                  <UIcon name="i-lucide-check" class="size-3.5 text-success" aria-hidden="true" />
                  Approved
                </p>
              </div>
              <div class="border border-default bg-elevated p-3">
                <span class="text-dimmed">Checks</span>
                <p class="mt-1 flex items-center gap-1.5 text-highlighted">
                  <UIcon name="i-lucide-circle-check" class="size-3.5 text-success" aria-hidden="true" />
                  Checks passed
                </p>
              </div>
              <div class="border border-default bg-elevated p-3">
                <span class="text-dimmed">Diff</span>
                <p class="mt-1 font-mono">
                  <span class="text-success">+142</span>
                  <span class="mx-1.5 text-dimmed">/</span>
                  <span class="text-error">-28</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Keyboard / step navigation bar -->
    <div class="flex items-center justify-between border-t border-default bg-elevated px-4 py-2 text-xs text-dimmed">
      <span>Step <span class="font-mono text-toned">{{ activeIndex + 1 }}/{{ stages.length }}</span> — {{ activeStage.label }}</span>
      <div class="flex items-center gap-1">
        <UButton
          icon="i-lucide-chevron-left"
          color="neutral"
          variant="ghost"
          size="xs"
          aria-label="Previous stage"
          :disabled="activeIndex === 0"
          @click="selectStage(activeIndex - 1)"
        />
        <UButton
          icon="i-lucide-chevron-right"
          color="neutral"
          variant="ghost"
          size="xs"
          aria-label="Next stage"
          :disabled="activeIndex === stages.length - 1"
          @click="selectStage(activeIndex + 1)"
        />
      </div>
    </div>
  </figure>
</template>

<style scoped>
.workflow-trace {
  transition: x2 200ms var(--ease-signal);
}
</style>
