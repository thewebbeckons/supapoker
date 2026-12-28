<script setup lang="ts">
import type { DashboardField } from "#shared/types/planning";
import { formatDuration } from "#shared/utils/planning";
import type { DashboardCardItem } from "./ProjectCard.vue";

const props = defineProps<{
  item: DashboardCardItem;
  fields: readonly DashboardField[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  allowReorder: boolean;
  isDropTarget?: boolean;
}>();

const emit = defineEmits<{
  "move": [direction: "up" | "down"];
  "dragstart": [event: DragEvent];
  "dragover": [event: DragEvent];
  "drop": [event: DragEvent];
  "dragend": [];
}>();

const { path } = useWorkspace();
const fieldSet = computed(() => new Set(props.fields));
const has = (field: DashboardField) => fieldSet.value.has(field);

const isOverdue = computed(() => {
  const target = props.item.project.targetDate;
  if (!target || props.item.project.status === "completed") return false;
  return target < new Date().toISOString().slice(0, 10);
});

const accentClass = computed(() => {
  if (props.isDropTarget) return "border-s-2 border-s-signal-500 bg-elevated/60";
  if (props.item.project.health === "off_track") return "border-s-2 border-s-error";
  if (props.item.project.health === "at_risk") return "border-s-2 border-s-warning";
  return "border-s-2 border-s-transparent";
});
</script>

<template>
  <li
    :draggable="allowReorder"
    class="transition-colors hover:bg-elevated/50"
    :class="accentClass"
    @dragstart="emit('dragstart', $event)"
    @dragover="emit('dragover', $event)"
    @drop="emit('drop', $event)"
    @dragend="emit('dragend')"
  >
    <div class="flex flex-col gap-3 px-4 py-3.5 lg:flex-row lg:items-center lg:gap-5">
      <!-- Primary identity + metadata -->
      <div class="min-w-0 flex-1 space-y-2">
        <div class="flex flex-wrap items-center gap-2">
          <NuxtLink
            :to="path(`projects/${item.project.id}`)"
            class="min-w-0 truncate text-sm font-medium text-highlighted hover:text-signal-400 focus-visible:outline-2 focus-visible:outline-primary"
          >
            {{ item.project.name }}
          </NuxtLink>

          <ProjectKindTag v-if="item.project.kind === 'asset'" :kind="item.project.kind" />
          <ProjectHealthBadge :health="item.project.health" size="xs" />
          <ProjectStatusBadge v-if="has('status')" :status="item.project.status" size="xs" />

          <span
            v-if="item.staleness.isStale && item.staleness.staleLabel"
            class="inline-flex items-center gap-1 text-xs text-warning"
          >
            <UIcon name="i-lucide-clock-alert" class="size-3.5 shrink-0" aria-hidden="true" />
            <span>{{ item.staleness.staleLabel }}</span>
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
          <span v-if="has('lead')" class="inline-flex items-center gap-1.5">
            <UAvatar
              v-if="item.project.lead"
              :src="item.project.lead.avatar ?? undefined"
              :alt="item.project.lead.name"
              size="3xs"
            />
            <UIcon v-else name="i-lucide-user" class="size-3.5 text-dimmed" aria-hidden="true" />
            <span :class="item.project.lead ? 'text-toned' : 'text-dimmed'">
              {{ item.project.lead?.name ?? "Unassigned" }}
            </span>
          </span>

          <span v-if="has('repo') && item.project.repoFullName" class="inline-flex items-center gap-1 font-mono">
            <UIcon name="i-lucide-folder-git-2" class="size-3.5 text-dimmed" aria-hidden="true" />
            <span>{{ item.project.repoFullName }}</span>
          </span>

          <span
            v-if="has('targetDate') && item.project.targetDate"
            class="inline-flex items-center gap-1 font-mono"
            :class="isOverdue ? 'text-warning' : 'text-muted'"
          >
            <UIcon name="i-lucide-calendar" class="size-3.5" aria-hidden="true" />
            <span>{{ item.project.targetDate }}</span>
          </span>

          <span v-if="has('pullRequests')" class="inline-flex items-center gap-1 font-mono">
            <UIcon
              name="i-lucide-git-pull-request"
              class="size-3.5"
              :class="item.pullRequests.total > 0 ? 'text-signal-400' : 'text-dimmed'"
              aria-hidden="true"
            />
            <span :class="item.pullRequests.total > 0 ? 'text-toned' : 'text-dimmed'">
              {{ item.pullRequests.open }} open
            </span>
            <span v-if="item.pullRequests.draft > 0" class="text-dimmed">
              · {{ item.pullRequests.draft }} draft
            </span>
          </span>

          <span v-if="has('time')" class="inline-flex items-center gap-1 font-mono">
            <UIcon name="i-lucide-timer" class="size-3.5 text-dimmed" aria-hidden="true" />
            <span :class="item.timeLast7DaysSeconds > 0 ? 'text-toned' : 'text-dimmed'">
              {{ formatDuration(item.timeLast7DaysSeconds) }}
            </span>
            <span class="text-dimmed">7d</span>
          </span>

          <div v-if="has('techStack') && item.project.techStack.length" class="flex flex-wrap items-center gap-1">
            <span
              v-for="tag in item.project.techStack.slice(0, 3)"
              :key="tag"
              class="border border-default bg-default px-1.5 py-0.5 text-[11px] text-toned"
            >
              {{ tag }}
            </span>
            <span v-if="item.project.techStack.length > 3" class="font-mono text-[11px] text-dimmed">
              +{{ item.project.techStack.length - 3 }}
            </span>
          </div>

          <div v-if="has('infrastructure') && item.project.infrastructure.length" class="flex flex-wrap items-center gap-1">
            <span
              v-for="tag in item.project.infrastructure.slice(0, 3)"
              :key="tag"
              class="inline-flex items-center gap-1 border border-default bg-default px-1.5 py-0.5 text-[11px] text-muted"
            >
              <UIcon name="i-lucide-server" class="size-2.5 text-dimmed" aria-hidden="true" />
              <span>{{ tag }}</span>
            </span>
            <span v-if="item.project.infrastructure.length > 3" class="font-mono text-[11px] text-dimmed">
              +{{ item.project.infrastructure.length - 3 }}
            </span>
          </div>
        </div>

        <p
          v-if="has('latestUpdate') && item.latestUpdate"
          class="flex flex-wrap items-baseline gap-x-2 text-xs text-muted"
        >
          <span class="min-w-0 flex-1 truncate">{{ item.latestUpdate.body }}</span>
          <span class="shrink-0 text-dimmed">
            {{ item.latestUpdate.author?.name ?? "Unknown" }} ·
            <span class="font-mono">{{ item.staleness.ageLabel }}</span>
          </span>
        </p>
      </div>

      <!-- Right column: progress + reorder controls -->
      <div class="flex shrink-0 items-center gap-3">
        <div v-if="has('progress')" class="w-full min-w-36 lg:w-44">
          <ProjectProgressBar
            :done="item.progress.done"
            :total="item.progress.total"
            :percent="item.progress.percent"
          />
        </div>

        <div v-if="allowReorder" class="flex shrink-0 items-center gap-0.5">
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-arrow-up"
            :disabled="!canMoveUp"
            :aria-label="`Move ${item.project.name} up`"
            @click="emit('move', 'up')"
          />
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-arrow-down"
            :disabled="!canMoveDown"
            :aria-label="`Move ${item.project.name} down`"
            @click="emit('move', 'down')"
          />
        </div>
      </div>
    </div>
  </li>
</template>
