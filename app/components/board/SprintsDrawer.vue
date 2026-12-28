<script setup lang="ts">
import type { Sprint } from "#shared/types/planning";
import type { SprintSummary } from "~~/server/api/workspaces/[workspace]/sprints/summaries.get";
import { formatPoints, formatShortDate } from "./-logic";

const props = defineProps<{
  open: boolean;
  activeSprint: Sprint | null;
  plannedSprints: Sprint[];
  completedSprints: Sprint[];
  summaries: Record<string, SprintSummary>;
  startingSprintId: string | null;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  "create": [];
  "edit": [sprint: Sprint];
  "start": [sprint: Sprint];
  "complete": [sprint: Sprint];
  "delete": [sprint: Sprint];
  "viewCompleted": [sprint: Sprint];
}>();

const isOpen = computed({
  get: () => props.open,
  set: value => emit("update:open", value),
});

function dateRange(sprint: Sprint) {
  const start = formatShortDate(sprint.startsOn);
  const end = formatShortDate(sprint.endsOn);
  if (start && end) return `${start} – ${end}`;
  if (start) return `Starts ${start}`;
  if (end) return `Ends ${end}`;
  return null;
}
</script>

<template>
  <USlideover
    v-model:open="isOpen"
    title="Sprints"
    description="Manage planned sprints and review completed ones."
  >
    <template #body>
      <div class="flex flex-col gap-6">
        <div class="flex justify-end">
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-plus"
            label="New sprint"
            @click="emit('create')"
          />
        </div>

        <section v-if="activeSprint" class="space-y-2">
          <h3 class="text-xs font-medium text-muted">Active sprint</h3>
          <div class="border border-signal-500/60 bg-elevated p-3 space-y-2.5">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 space-y-0.5">
                <div class="flex items-center gap-2">
                  <span class="size-1.5 shrink-0 bg-signal-500" aria-hidden="true" />
                  <span class="font-medium text-highlighted">{{ activeSprint.name }}</span>
                </div>
                <p v-if="dateRange(activeSprint)" class="font-mono text-xs text-dimmed">
                  {{ dateRange(activeSprint) }}
                </p>
                <p v-if="activeSprint.goal" class="text-xs text-muted text-pretty">
                  {{ activeSprint.goal }}
                </p>
              </div>
              <div class="flex shrink-0 items-center gap-1">
                <UButton
                  color="neutral"
                  variant="ghost"
                  size="xs"
                  icon="i-lucide-pencil"
                  :aria-label="`Edit ${activeSprint.name}`"
                  @click="emit('edit', activeSprint)"
                />
              </div>
            </div>
            <div class="flex items-center justify-between gap-2 border-t border-default pt-2.5">
              <span class="font-mono text-xs text-muted">
                {{ summaries[activeSprint.id]?.doneItems ?? 0 }} / {{ summaries[activeSprint.id]?.totalItems ?? 0 }} done
              </span>
              <UButton
                color="neutral"
                variant="outline"
                size="xs"
                icon="i-lucide-check"
                label="Complete sprint"
                @click="emit('complete', activeSprint)"
              />
            </div>
          </div>
        </section>

        <section class="space-y-2">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-medium text-muted">Planned sprints</h3>
            <span class="font-mono text-xs text-dimmed">{{ plannedSprints.length }}</span>
          </div>

          <p v-if="!plannedSprints.length" class="border border-default px-3 py-4 text-xs text-dimmed">
            No planned sprints yet. Create one to prepare the next cycle or roll over unfinished work.
          </p>

          <ul v-else class="divide-y divide-default border border-default">
            <li v-for="sprint in plannedSprints" :key="sprint.id" class="space-y-2 bg-elevated p-3">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0 space-y-0.5">
                  <div class="font-medium text-highlighted">{{ sprint.name }}</div>
                  <p v-if="dateRange(sprint)" class="font-mono text-xs text-dimmed">
                    {{ dateRange(sprint) }}
                  </p>
                  <p v-if="sprint.goal" class="text-xs text-muted text-pretty">
                    {{ sprint.goal }}
                  </p>
                </div>
                <div class="flex shrink-0 items-center gap-1">
                  <UButton
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-pencil"
                    :aria-label="`Edit ${sprint.name}`"
                    @click="emit('edit', sprint)"
                  />
                  <UButton
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-trash-2"
                    :aria-label="`Delete ${sprint.name}`"
                    @click="emit('delete', sprint)"
                  />
                </div>
              </div>

              <div class="flex items-center justify-between gap-2 pt-1">
                <span class="font-mono text-xs text-dimmed">
                  {{ summaries[sprint.id]?.totalItems ?? 0 }} queued
                </span>
                <UTooltip
                  :text="activeSprint ? 'Complete the active sprint first' : 'Start this sprint'"
                >
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-play"
                    label="Start"
                    :loading="startingSprintId === sprint.id"
                    :disabled="Boolean(activeSprint) || (startingSprintId !== null && startingSprintId !== sprint.id)"
                    @click="emit('start', sprint)"
                  />
                </UTooltip>
              </div>
            </li>
          </ul>
        </section>

        <section class="space-y-2">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-medium text-muted">Completed sprints</h3>
            <span class="font-mono text-xs text-dimmed">{{ completedSprints.length }}</span>
          </div>

          <p v-if="!completedSprints.length" class="border border-default px-3 py-4 text-xs text-dimmed">
            Completed sprints will appear here as read-only summaries.
          </p>

          <ul v-else class="divide-y divide-default border border-default">
            <li v-for="sprint in completedSprints" :key="sprint.id">
              <button
                type="button"
                class="flex w-full cursor-pointer items-center justify-between gap-3 bg-elevated px-3 py-2.5 text-start transition-colors hover:bg-accented focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primary"
                @click="emit('viewCompleted', sprint)"
              >
                <div class="min-w-0">
                  <div class="truncate text-sm font-medium text-highlighted">{{ sprint.name }}</div>
                  <div class="font-mono text-xs text-dimmed">
                    {{ summaries[sprint.id]?.doneItems ?? 0 }} done · {{ formatPoints(summaries[sprint.id]?.donePoints ?? 0) }} pts
                  </div>
                </div>
                <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-dimmed" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </USlideover>
</template>
