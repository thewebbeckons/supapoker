<script setup lang="ts">
import type { Sprint } from "#shared/types/planning";
import type { SprintSummary } from "~~/server/api/workspaces/[workspace]/sprints/summaries.get";
import { formatPoints, formatShortDate } from "./-logic";

const props = defineProps<{
  plannedSprints: Sprint[];
  completedSprints: Sprint[];
  summaries: Record<string, SprintSummary>;
  startingSprintId: string | null;
}>();

const emit = defineEmits<{
  create: [];
  start: [sprint: Sprint];
  edit: [sprint: Sprint];
  delete: [sprint: Sprint];
  viewCompleted: [sprint: Sprint];
}>();

function dateRange(sprint: Sprint) {
  const start = formatShortDate(sprint.startsOn);
  const end = formatShortDate(sprint.endsOn);
  if (start && end) return `${start} – ${end}`;
  if (start) return `Starts ${start}`;
  if (end) return `Ends ${end}`;
  return "No dates set";
}

function completedDate(iso: string | null) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-4xl flex-col gap-8">
    <section aria-labelledby="planned-sprints-heading" class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 id="planned-sprints-heading" class="text-base font-medium text-highlighted">
            No active sprint
          </h1>
          <p class="text-sm text-muted">
            Start a planned sprint to open the board, or create a new one.
          </p>
        </div>
        <UButton
          v-if="plannedSprints.length"
          color="neutral"
          variant="outline"
          icon="i-lucide-plus"
          label="New sprint"
          @click="emit('create')"
        />
      </div>

      <WorkspaceEmptyState
        v-if="!plannedSprints.length"
        icon="i-lucide-square-kanban"
        title="Create your first sprint"
        description="Plan a timeboxed sprint, pull estimated work from the backlog, and track progress across the board."
      >
        <UButton
          color="primary"
          label="Create sprint"
          icon="i-lucide-plus"
          @click="emit('create')"
        />
      </WorkspaceEmptyState>

      <ul v-else class="divide-y divide-default border border-default bg-muted">
        <li
          v-for="(sprint, index) in plannedSprints"
          :key="sprint.id"
          class="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-2.5">
              <span class="font-medium text-highlighted">{{ sprint.name }}</span>
              <span class="font-mono text-xs text-dimmed">{{ dateRange(sprint) }}</span>
              <span
                v-if="summaries[sprint.id]?.totalItems"
                class="font-mono text-xs text-muted"
              >
                {{ summaries[sprint.id]!.totalItems }} {{ summaries[sprint.id]!.totalItems === 1 ? "item" : "items" }}
              </span>
            </div>
            <p v-if="sprint.goal" class="text-sm text-muted text-pretty">
              {{ sprint.goal }}
            </p>
          </div>

          <div class="flex shrink-0 flex-wrap items-center gap-2">
            <UButton
              :color="index === 0 ? 'primary' : 'neutral'"
              :variant="index === 0 ? 'solid' : 'outline'"
              size="sm"
              icon="i-lucide-play"
              label="Start sprint"
              :loading="startingSprintId === sprint.id"
              :disabled="startingSprintId !== null && startingSprintId !== sprint.id"
              @click="emit('start', sprint)"
            />
            <UButton
              color="neutral"
              variant="ghost"
              size="sm"
              icon="i-lucide-pencil"
              :aria-label="`Edit ${sprint.name}`"
              @click="emit('edit', sprint)"
            />
            <UButton
              color="neutral"
              variant="ghost"
              size="sm"
              icon="i-lucide-trash-2"
              :aria-label="`Delete ${sprint.name}`"
              @click="emit('delete', sprint)"
            />
          </div>
        </li>
      </ul>
    </section>

    <section v-if="completedSprints.length" aria-labelledby="completed-sprints-heading" class="space-y-3">
      <div class="flex items-center justify-between gap-2">
        <h2 id="completed-sprints-heading" class="text-sm font-medium text-highlighted">
          Completed sprints
        </h2>
        <span class="font-mono text-xs text-dimmed">{{ completedSprints.length }}</span>
      </div>

      <ul class="divide-y divide-default border border-default bg-muted">
        <li v-for="sprint in completedSprints" :key="sprint.id">
          <button
            type="button"
            class="flex w-full cursor-pointer flex-col gap-2 px-4 py-3 text-start transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primary sm:flex-row sm:items-center sm:justify-between"
            @click="emit('viewCompleted', sprint)"
          >
            <div class="min-w-0 space-y-0.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium text-highlighted">{{ sprint.name }}</span>
                <span v-if="completedDate(sprint.completedAt)" class="font-mono text-xs text-dimmed">
                  Completed {{ completedDate(sprint.completedAt) }}
                </span>
              </div>
              <p v-if="sprint.goal" class="truncate text-xs text-muted">
                {{ sprint.goal }}
              </p>
            </div>

            <div class="flex shrink-0 items-center gap-4 font-mono text-xs">
              <span class="text-toned">
                {{ summaries[sprint.id]?.doneItems ?? 0 }} {{ (summaries[sprint.id]?.doneItems ?? 0) === 1 ? "item" : "items" }} done
              </span>
              <span class="text-muted">
                {{ formatPoints(summaries[sprint.id]?.donePoints ?? 0) }} pts
              </span>
              <UIcon name="i-lucide-chevron-right" class="size-4 text-dimmed" aria-hidden="true" />
            </div>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>
