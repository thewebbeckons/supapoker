<script setup lang="ts">
import type { ProjectRef, Sprint, WorkspaceMember } from "#shared/types/planning";
import { computeDaysLeft, formatPoints, formatShortDate, type SprintProgress } from "./-logic";

const props = defineProps<{
  sprint: Sprint;
  progress: SprintProgress;
  members: WorkspaceMember[];
  projects: ProjectRef[];
  currentUserId: string | null;
  assigneeFilter: string;
  projectFilter: string;
  visibleCount: number;
  totalCount: number;
}>();

const emit = defineEmits<{
  "update:assigneeFilter": [value: string];
  "update:projectFilter": [value: string];
  "clearFilters": [];
}>();

const daysLeft = computed(() => computeDaysLeft(props.sprint.endsOn));

const dateRangeLabel = computed(() => {
  const start = formatShortDate(props.sprint.startsOn);
  const end = formatShortDate(props.sprint.endsOn);
  if (start && end) return `${start} – ${end}`;
  if (start) return `Starts ${start}`;
  if (end) return `Ends ${end}`;
  return null;
});

const progressLabel = computed(() => {
  if (props.progress.mode === "points") {
    return `${formatPoints(props.progress.donePoints)} / ${formatPoints(props.progress.totalPoints)} pts`;
  }
  const unit = props.progress.totalItems === 1 ? "item" : "items";
  return `${props.progress.doneItems} / ${props.progress.totalItems} ${unit}`;
});

const isOnlyMine = computed(() => Boolean(props.currentUserId && props.assigneeFilter === props.currentUserId));
const hasActiveFilters = computed(() => props.assigneeFilter !== "all" || props.projectFilter !== "all");

const assigneeOptions = computed(() => [
  { label: "All assignees", value: "all" },
  { label: "Unassigned", value: "unassigned" },
  ...props.members.map(member => ({ label: member.name, value: member.id })),
]);

const projectOptions = computed(() => [
  { label: "All projects", value: "all" },
  { label: "No project", value: "none" },
  ...props.projects.map(project => ({ label: project.name, value: project.id })),
]);

function toggleOnlyMine() {
  if (!props.currentUserId) return;
  emit("update:assigneeFilter", isOnlyMine.value ? "all" : props.currentUserId);
}
</script>

<template>
  <div class="shrink-0 space-y-3 border-b border-default pb-3">
    <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
      <div class="min-w-0 space-y-1">
        <div class="flex flex-wrap items-center gap-2">
          <span class="size-2 shrink-0 bg-signal-500" aria-hidden="true" />
          <h1 class="text-base font-medium text-highlighted">{{ sprint.name }}</h1>
          <span
            v-if="daysLeft"
            class="font-mono text-xs"
            :class="daysLeft.isOverdue ? 'text-error' : daysLeft.isToday ? 'text-warning' : 'text-signal-400'"
          >
            {{ daysLeft.label }}
          </span>
          <span v-if="dateRangeLabel" class="font-mono text-xs text-dimmed">
            {{ dateRangeLabel }}
          </span>
        </div>
        <p v-if="sprint.goal" class="max-w-3xl text-sm text-muted text-pretty">
          {{ sprint.goal }}
        </p>
      </div>

      <div class="flex shrink-0 items-center gap-3 font-mono text-xs">
        <span class="text-toned">{{ progressLabel }}</span>
        <span class="text-dimmed">{{ progress.percent }}%</span>
      </div>
    </div>

    <div
      role="progressbar"
      :aria-valuenow="progress.percent"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="`Sprint progress: ${progressLabel}`"
      class="h-1 w-full bg-accented"
    >
      <div
        class="h-full bg-signal-500 transition-[width] duration-200"
        :style="{ width: `${progress.percent}%` }"
      />
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <UButton
        v-if="currentUserId"
        size="xs"
        :color="isOnlyMine ? 'primary' : 'neutral'"
        variant="outline"
        icon="i-lucide-user"
        label="Only mine"
        :aria-pressed="isOnlyMine"
        :class="isOnlyMine ? 'border-signal-500 text-signal-400 bg-signal-950/50' : ''"
        @click="toggleOnlyMine"
      />

      <USelect
        :model-value="assigneeFilter"
        :items="assigneeOptions"
        value-key="value"
        size="xs"
        color="neutral"
        variant="outline"
        aria-label="Filter by assignee"
        class="w-40"
        @update:model-value="emit('update:assigneeFilter', String($event))"
      />

      <USelect
        :model-value="projectFilter"
        :items="projectOptions"
        value-key="value"
        size="xs"
        color="neutral"
        variant="outline"
        aria-label="Filter by project"
        class="w-44"
        @update:model-value="emit('update:projectFilter', String($event))"
      />

      <UButton
        v-if="hasActiveFilters"
        size="xs"
        color="neutral"
        variant="ghost"
        icon="i-lucide-x"
        label="Clear filters"
        @click="emit('clearFilters')"
      />

      <span
        v-if="hasActiveFilters"
        class="ms-auto font-mono text-xs text-dimmed"
      >
        Showing {{ visibleCount }} of {{ totalCount }}
      </span>
    </div>
  </div>
</template>
