<script setup lang="ts">
import type { ProjectRef, WorkspaceMember } from "#shared/types/planning";
import { formatDuration } from "#shared/utils/planning";
import { formatDateRangeLabel, isValidDateString, type ReportRangePreset, type TimeReport } from "./-helpers";

const ALL_VALUE = "__all__";

export type ReportRangeSelection = ReportRangePreset | "custom";

const props = defineProps<{
  report: TimeReport | null;
  preset: ReportRangeSelection;
  from: string;
  to: string;
  projectId: string | null;
  userId: string | null;
  projects: ProjectRef[];
  members: WorkspaceMember[];
  loading: boolean;
  exporting: boolean;
  error: string | null;
}>();

const emit = defineEmits<{
  (e: "select-preset", preset: ReportRangeSelection): void;
  (e: "update-custom-range", payload: { from: string; to: string }): void;
  (e: "update-project", projectId: string | null): void;
  (e: "update-user", userId: string | null): void;
  (e: "export-csv" | "retry"): void;
}>();

const { open: openWorkItem } = useWorkItemPanel();

const PRESETS: { id: ReportRangeSelection; label: string }[] = [
  { id: "this_week", label: "This week" },
  { id: "last_week", label: "Last week" },
  { id: "this_month", label: "This month" },
  { id: "custom", label: "Custom" },
];

const projectModel = computed({
  get: () => props.projectId ?? ALL_VALUE,
  set: value => emit("update-project", value === ALL_VALUE ? null : value),
});

const userModel = computed({
  get: () => props.userId ?? ALL_VALUE,
  set: value => emit("update-user", value === ALL_VALUE ? null : value),
});

const projectOptions = computed(() => [
  { label: "All projects and assets", value: ALL_VALUE },
  ...props.projects.map(project => ({
    label: project.kind === "asset" ? `${project.name} (Asset)` : project.name,
    value: project.id,
  })),
]);

const memberOptions = computed(() => [
  { label: "All people", value: ALL_VALUE },
  ...props.members.map(member => ({
    label: member.name,
    value: member.id,
  })),
]);

const customFrom = ref(props.from);
const customTo = ref(props.to);

watch([() => props.from, () => props.to], ([nextFrom, nextTo]) => {
  customFrom.value = nextFrom;
  customTo.value = nextTo;
});

const customRangeError = computed(() => {
  if (props.preset !== "custom") return null;
  if (!isValidDateString(customFrom.value) || !isValidDateString(customTo.value)) {
    return "Choose valid start and end dates.";
  }
  if (customFrom.value > customTo.value) {
    return "Start date must be on or before end date.";
  }
  return null;
});

function applyCustomDates() {
  if (customRangeError.value) return;
  emit("update-custom-range", { from: customFrom.value, to: customTo.value });
}

const rangeLabel = computed(() =>
  isValidDateString(props.from) && isValidDateString(props.to)
    ? formatDateRangeLabel(props.from, props.to)
    : "",
);

const maxProjectSeconds = computed(() =>
  Math.max(1, ...(props.report?.byProject.map(row => row.totalSeconds) ?? [1])),
);

const maxPersonSeconds = computed(() =>
  Math.max(1, ...(props.report?.byPerson.map(row => row.totalSeconds) ?? [1])),
);

const maxItemSeconds = computed(() => {
  const values = props.report?.byItem.map(row => row.totalSeconds) ?? [];
  if (props.report?.withoutItem.totalSeconds) {
    values.push(props.report.withoutItem.totalSeconds);
  }
  return Math.max(1, ...values);
});

function barWidthPercent(seconds: number, maxSeconds: number): string {
  if (seconds <= 0 || maxSeconds <= 0) return "0%";
  const pct = Math.max(2, Math.round((seconds / maxSeconds) * 100));
  return `${Math.min(100, pct)}%`;
}

function sharePercent(seconds: number): string {
  const total = props.report?.totalSeconds ?? 0;
  if (total <= 0) return "0%";
  return `${Math.round((seconds / total) * 100)}%`;
}

function formatDecimalHours(seconds: number): string {
  return `${(Math.max(0, seconds) / 3600).toFixed(2)}h`;
}
</script>

<template>
  <div class="space-y-5">
    <!-- Controls bar -->
    <div class="space-y-3 border border-default bg-muted p-3">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-1" role="group" aria-label="Date range presets">
          <UButton
            v-for="item in PRESETS"
            :key="item.id"
            color="neutral"
            variant="outline"
            size="xs"
            :label="item.label"
            :aria-pressed="preset === item.id"
            :class="preset === item.id ? 'border-signal-500 bg-elevated text-signal-400' : 'text-muted'"
            @click="emit('select-preset', item.id)"
          />
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <span v-if="rangeLabel" class="font-mono text-xs text-muted">{{ rangeLabel }}</span>
          <UButton
            color="neutral"
            variant="outline"
            size="xs"
            icon="i-lucide-download"
            label="Export CSV"
            :loading="exporting"
            :disabled="Boolean(customRangeError)"
            @click="emit('export-csv')"
          />
        </div>
      </div>

      <!-- Custom date inputs + filters -->
      <div class="flex flex-wrap items-end gap-3 border-t border-default pt-3">
        <template v-if="preset === 'custom'">
          <div class="min-w-36 flex-1 sm:flex-none">
            <label for="report-from" class="mb-1 block text-xs text-muted">From</label>
            <UInput
              id="report-from"
              v-model="customFrom"
              type="date"
              size="xs"
              class="w-full font-mono"
              @change="applyCustomDates"
            />
          </div>
          <div class="min-w-36 flex-1 sm:flex-none">
            <label for="report-to" class="mb-1 block text-xs text-muted">To</label>
            <UInput
              id="report-to"
              v-model="customTo"
              type="date"
              size="xs"
              class="w-full font-mono"
              @change="applyCustomDates"
            />
          </div>
        </template>

        <div class="min-w-44 flex-1 sm:max-w-56">
          <label for="report-project-filter" class="mb-1 block text-xs text-muted">Project or asset</label>
          <USelect
            id="report-project-filter"
            v-model="projectModel"
            :items="projectOptions"
            value-key="value"
            size="xs"
            class="w-full"
          />
        </div>

        <div class="min-w-44 flex-1 sm:max-w-56">
          <label for="report-user-filter" class="mb-1 block text-xs text-muted">Person</label>
          <USelect
            id="report-user-filter"
            v-model="userModel"
            :items="memberOptions"
            value-key="value"
            size="xs"
            class="w-full"
          />
        </div>
      </div>

      <p v-if="customRangeError" class="text-xs text-error" role="alert">
        {{ customRangeError }}
      </p>
    </div>

    <!-- Error state -->
    <div
      v-if="error"
      class="flex flex-wrap items-center justify-between gap-3 border border-error/40 bg-muted px-4 py-3 text-sm"
      role="alert"
    >
      <p class="text-error">{{ error }}</p>
      <UButton color="neutral" variant="outline" size="xs" label="Retry" @click="emit('retry')" />
    </div>

    <!-- Loading state -->
    <div v-else-if="loading && !report" class="space-y-4">
      <div class="grid grid-cols-2 border border-default bg-muted sm:grid-cols-4">
        <div v-for="n in 4" :key="n" class="border-b border-r border-default p-4 last:border-r-0">
          <div class="h-3 w-16 animate-pulse bg-elevated" />
          <div class="mt-2 h-6 w-20 animate-pulse bg-elevated" />
        </div>
      </div>
      <div class="border border-default bg-muted p-4 space-y-3">
        <div v-for="n in 4" :key="n" class="h-5 animate-pulse bg-elevated" />
      </div>
    </div>

    <!-- Empty state -->
    <WorkspaceEmptyState
      v-else-if="!report || report.entryCount === 0"
      icon="i-lucide-bar-chart-3"
      title="No time logged in this range"
      description="Try a wider date range, clear filters, or log completed time entries first."
    />

    <!-- Report breakdown -->
    <template v-else>
      <!-- Summary strip -->
      <dl class="grid grid-cols-2 divide-x divide-y divide-default border border-default bg-muted sm:grid-cols-4 sm:divide-y-0">
        <div class="px-4 py-3">
          <dt class="text-xs text-muted">Total time</dt>
          <dd class="mt-1 flex items-baseline gap-2">
            <span class="font-mono text-lg font-medium text-highlighted">
              {{ formatDuration(report.totalSeconds) }}
            </span>
            <span class="font-mono text-xs text-dimmed">
              {{ formatDecimalHours(report.totalSeconds) }}
            </span>
          </dd>
        </div>

        <div class="px-4 py-3">
          <dt class="text-xs text-muted">Entries</dt>
          <dd class="mt-1 font-mono text-lg font-medium text-highlighted">
            {{ report.entryCount }}
          </dd>
        </div>

        <div class="px-4 py-3">
          <dt class="text-xs text-muted">Projects and assets</dt>
          <dd class="mt-1 font-mono text-lg font-medium text-highlighted">
            {{ report.byProject.length }}
          </dd>
        </div>

        <div class="px-4 py-3">
          <dt class="text-xs text-muted">People</dt>
          <dd class="mt-1 font-mono text-lg font-medium text-highlighted">
            {{ report.byPerson.length }}
          </dd>
        </div>
      </dl>

      <!-- By project or asset -->
      <section aria-labelledby="report-by-project-heading" class="border border-default bg-muted">
        <div class="flex items-center justify-between border-b border-default bg-elevated px-4 py-2.5">
          <h2 id="report-by-project-heading" class="text-sm font-medium text-highlighted">
            By project or asset
          </h2>
          <span class="font-mono text-xs text-dimmed">
            {{ report.byProject.length }}
          </span>
        </div>

        <ul class="divide-y divide-default" role="list">
          <li v-for="bucket in report.byProject" :key="bucket.project.id" class="px-4 py-3">
            <div class="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <div class="flex min-w-0 items-center gap-2">
                <span class="truncate font-medium text-highlighted">{{ bucket.project.name }}</span>
                <span
                  v-if="bucket.project.kind === 'asset'"
                  class="shrink-0 border border-default px-1 py-0.5 text-[10px] text-dimmed"
                >
                  Asset
                </span>
              </div>
              <div class="flex shrink-0 items-baseline gap-3 font-mono text-xs">
                <span class="text-dimmed">{{ bucket.entryCount }} {{ bucket.entryCount === 1 ? "entry" : "entries" }}</span>
                <span class="text-muted">{{ sharePercent(bucket.totalSeconds) }}</span>
                <span class="font-medium text-highlighted">{{ formatDuration(bucket.totalSeconds) }}</span>
              </div>
            </div>
            <div class="mt-2 h-1.5 w-full bg-elevated" aria-hidden="true">
              <div
                class="h-full bg-signal-500 transition-[width] duration-200"
                :style="{ width: barWidthPercent(bucket.totalSeconds, maxProjectSeconds) }"
              />
            </div>
          </li>
        </ul>
      </section>

      <!-- By person -->
      <section aria-labelledby="report-by-person-heading" class="border border-default bg-muted">
        <div class="flex items-center justify-between border-b border-default bg-elevated px-4 py-2.5">
          <h2 id="report-by-person-heading" class="text-sm font-medium text-highlighted">
            By person
          </h2>
          <span class="font-mono text-xs text-dimmed">
            {{ report.byPerson.length }}
          </span>
        </div>

        <ul class="divide-y divide-default" role="list">
          <li v-for="bucket in report.byPerson" :key="bucket.user.id" class="px-4 py-3">
            <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div class="flex min-w-0 items-center gap-2">
                <UAvatar :src="bucket.user.avatar ?? undefined" :alt="bucket.user.name" size="2xs" />
                <span class="truncate font-medium text-highlighted">{{ bucket.user.name }}</span>
              </div>
              <div class="flex shrink-0 items-baseline gap-3 font-mono text-xs">
                <span class="text-dimmed">{{ bucket.entryCount }} {{ bucket.entryCount === 1 ? "entry" : "entries" }}</span>
                <span class="text-muted">{{ sharePercent(bucket.totalSeconds) }}</span>
                <span class="font-medium text-highlighted">{{ formatDuration(bucket.totalSeconds) }}</span>
              </div>
            </div>
            <div class="mt-2 h-1.5 w-full bg-elevated" aria-hidden="true">
              <div
                class="h-full bg-signal-500 transition-[width] duration-200"
                :style="{ width: barWidthPercent(bucket.totalSeconds, maxPersonSeconds) }"
              />
            </div>
          </li>
        </ul>
      </section>

      <!-- By work item -->
      <section aria-labelledby="report-by-item-heading" class="border border-default bg-muted">
        <div class="flex items-center justify-between border-b border-default bg-elevated px-4 py-2.5">
          <h2 id="report-by-item-heading" class="text-sm font-medium text-highlighted">
            By work item
          </h2>
          <span class="font-mono text-xs text-dimmed">
            {{ report.byItem.length }}
          </span>
        </div>

        <ul v-if="report.byItem.length > 0 || report.withoutItem.totalSeconds > 0" class="divide-y divide-default" role="list">
          <li v-for="bucket in report.byItem" :key="bucket.workItem.id" class="px-4 py-3">
            <div class="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <div class="flex min-w-0 items-baseline gap-2">
                <button
                  type="button"
                  class="shrink-0 cursor-pointer font-mono text-xs text-signal-400 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                  @click="openWorkItem(bucket.workItem.number)"
                >
                  {{ bucket.workItem.ref }}
                </button>
                <span class="truncate text-highlighted">{{ bucket.workItem.title }}</span>
                <span v-if="bucket.workItem.project" class="hidden shrink-0 text-xs text-dimmed sm:inline">
                  {{ bucket.workItem.project.name }}
                </span>
              </div>
              <div class="flex shrink-0 items-baseline gap-3 font-mono text-xs">
                <span class="text-dimmed">{{ bucket.entryCount }} {{ bucket.entryCount === 1 ? "entry" : "entries" }}</span>
                <span class="text-muted">{{ sharePercent(bucket.totalSeconds) }}</span>
                <span class="font-medium text-highlighted">{{ formatDuration(bucket.totalSeconds) }}</span>
              </div>
            </div>
            <div class="mt-2 h-1.5 w-full bg-elevated" aria-hidden="true">
              <div
                class="h-full bg-signal-500 transition-[width] duration-200"
                :style="{ width: barWidthPercent(bucket.totalSeconds, maxItemSeconds) }"
              />
            </div>
          </li>

          <li v-if="report.withoutItem.totalSeconds > 0" class="px-4 py-3">
            <div class="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span class="text-muted">No work item</span>
              <div class="flex shrink-0 items-baseline gap-3 font-mono text-xs">
                <span class="text-dimmed">
                  {{ report.withoutItem.entryCount }} {{ report.withoutItem.entryCount === 1 ? "entry" : "entries" }}
                </span>
                <span class="text-muted">{{ sharePercent(report.withoutItem.totalSeconds) }}</span>
                <span class="font-medium text-highlighted">{{ formatDuration(report.withoutItem.totalSeconds) }}</span>
              </div>
            </div>
            <div class="mt-2 h-1.5 w-full bg-elevated" aria-hidden="true">
              <div
                class="h-full bg-signal-500/50 transition-[width] duration-200"
                :style="{ width: barWidthPercent(report.withoutItem.totalSeconds, maxItemSeconds) }"
              />
            </div>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
