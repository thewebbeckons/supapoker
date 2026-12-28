<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";
import type { DashboardField, Project, ProjectUpdate } from "#shared/types/planning";
import { formatDuration } from "#shared/utils/planning";

export interface DashboardCardItem {
  project: Project;
  progress: {
    done: number;
    total: number;
    percent: number;
  };
  pullRequests: {
    open: number;
    draft: number;
    total: number;
  };
  timeLast7DaysSeconds: number;
  latestUpdate: ProjectUpdate | null;
  staleness: {
    isStale: boolean;
    ageDays: number | null;
    ageLabel: string | null;
    staleLabel: string | null;
  };
}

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

const topBarClass = computed(() => {
  if (props.item.project.health === "off_track") return "bg-error";
  if (props.item.project.health === "at_risk") return "bg-warning";
  return "bg-transparent";
});

const borderClass = computed(() => {
  if (props.isDropTarget) return "border-signal-500";
  if (props.item.project.health === "off_track") return "border-error/45 hover:border-error/70";
  if (props.item.project.health === "at_risk") return "border-warning/35 hover:border-warning/60";
  return "border-default hover:border-accented";
});

const hasMetaStrip = computed(() =>
  has("status") || has("lead") || has("repo") || has("targetDate") || has("pullRequests") || has("time"),
);

const menuItems = computed<DropdownMenuItem[][]>(() => {
  const groups: DropdownMenuItem[][] = [
    [
      {
        label: "Open project",
        icon: "i-lucide-arrow-up-right",
        to: path(`projects/${props.item.project.id}`),
      },
    ],
  ];

  if (props.allowReorder && (props.canMoveUp || props.canMoveDown)) {
    const moveGroup: DropdownMenuItem[] = [];
    if (props.canMoveUp) {
      moveGroup.push({
        label: "Move earlier",
        icon: "i-lucide-arrow-up",
        onSelect: () => emit("move", "up"),
      });
    }
    if (props.canMoveDown) {
      moveGroup.push({
        label: "Move later",
        icon: "i-lucide-arrow-down",
        onSelect: () => emit("move", "down"),
      });
    }
    groups.push(moveGroup);
  }

  return groups;
});
</script>

<template>
  <article
    :draggable="allowReorder"
    class="flex min-w-0 flex-col border bg-muted transition-colors"
    :class="borderClass"
    @dragstart="emit('dragstart', $event)"
    @dragover="emit('dragover', $event)"
    @drop="emit('drop', $event)"
    @dragend="emit('dragend')"
  >
    <!-- 2px top severity indicator -->
    <div class="h-0.5 w-full" :class="topBarClass" aria-hidden="true" />

    <!-- Header -->
    <div class="flex items-start justify-between gap-2 px-4 pt-3.5 pb-3">
      <div class="min-w-0 flex-1 space-y-1">
        <div class="flex flex-wrap items-center gap-1.5">
          <NuxtLink
            :to="path(`projects/${item.project.id}`)"
            class="min-w-0 truncate text-sm font-medium text-highlighted hover:text-signal-400 focus-visible:outline-2 focus-visible:outline-primary"
          >
            {{ item.project.name }}
          </NuxtLink>
          <ProjectKindTag v-if="item.project.kind === 'asset'" :kind="item.project.kind" />
          <UBadge
            v-if="item.project.archivedAt"
            color="neutral"
            variant="outline"
            size="xs"
            label="Archived"
          />
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <ProjectHealthBadge :health="item.project.health" size="xs" />
          <span
            v-if="!has('latestUpdate') && item.staleness.isStale && item.staleness.staleLabel"
            class="inline-flex items-center gap-1 text-[11px] text-warning"
          >
            <UIcon name="i-lucide-clock-alert" class="size-3 shrink-0" aria-hidden="true" />
            <span>{{ item.staleness.staleLabel }}</span>
          </span>
        </div>
      </div>

      <UDropdownMenu :items="menuItems" :content="{ align: 'end' }">
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-lucide-ellipsis"
          :aria-label="`Options for ${item.project.name}`"
        />
      </UDropdownMenu>
    </div>

    <!-- Body -->
    <div class="flex flex-1 flex-col gap-3 px-4 pb-3.5">
      <!-- Compact metadata grid -->
      <div v-if="hasMetaStrip" class="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-xs text-muted">
        <ProjectStatusBadge v-if="has('status')" :status="item.project.status" size="xs" />

        <span v-if="has('lead')" class="inline-flex min-w-0 items-center gap-1.5">
          <UAvatar
            v-if="item.project.lead"
            :src="item.project.lead.avatar ?? undefined"
            :alt="item.project.lead.name"
            size="3xs"
          />
          <UIcon v-else name="i-lucide-user" class="size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
          <span class="truncate" :class="item.project.lead ? 'text-toned' : 'text-dimmed'">
            {{ item.project.lead?.name ?? "Unassigned" }}
          </span>
        </span>

        <span v-if="has('repo') && item.project.repoFullName" class="inline-flex min-w-0 items-center gap-1 font-mono text-muted">
          <UIcon name="i-lucide-folder-git-2" class="size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
          <span class="truncate">{{ item.project.repoFullName }}</span>
        </span>

        <span
          v-if="has('targetDate') && item.project.targetDate"
          class="inline-flex items-center gap-1 font-mono"
          :class="isOverdue ? 'text-warning' : 'text-muted'"
        >
          <UIcon name="i-lucide-calendar" class="size-3.5 shrink-0" :class="isOverdue ? 'text-warning' : 'text-dimmed'" aria-hidden="true" />
          <span>{{ item.project.targetDate }}</span>
        </span>

        <span v-if="has('pullRequests')" class="inline-flex items-center gap-1 font-mono">
          <UIcon
            name="i-lucide-git-pull-request"
            class="size-3.5 shrink-0"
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
          <UIcon name="i-lucide-timer" class="size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
          <span :class="item.timeLast7DaysSeconds > 0 ? 'text-toned' : 'text-dimmed'">
            {{ formatDuration(item.timeLast7DaysSeconds) }}
          </span>
          <span class="text-dimmed">7d</span>
        </span>
      </div>

      <!-- Tech stack -->
      <div v-if="has('techStack') && item.project.techStack.length" class="flex flex-wrap items-center gap-1">
        <span
          v-for="tag in item.project.techStack.slice(0, 4)"
          :key="tag"
          class="border border-default bg-default px-1.5 py-0.5 text-[11px] text-toned"
        >
          {{ tag }}
        </span>
        <span v-if="item.project.techStack.length > 4" class="font-mono text-[11px] text-dimmed">
          +{{ item.project.techStack.length - 4 }}
        </span>
      </div>

      <!-- Infrastructure -->
      <div v-if="has('infrastructure') && item.project.infrastructure.length" class="flex flex-wrap items-center gap-1">
        <span
          v-for="tag in item.project.infrastructure.slice(0, 4)"
          :key="tag"
          class="inline-flex items-center gap-1 border border-default bg-default px-1.5 py-0.5 text-[11px] text-muted"
        >
          <UIcon name="i-lucide-server" class="size-2.5 shrink-0 text-dimmed" aria-hidden="true" />
          <span>{{ tag }}</span>
        </span>
        <span v-if="item.project.infrastructure.length > 4" class="font-mono text-[11px] text-dimmed">
          +{{ item.project.infrastructure.length - 4 }}
        </span>
      </div>

      <!-- Progress bar -->
      <ProjectProgressBar
        v-if="has('progress')"
        class="mt-auto pt-1"
        :done="item.progress.done"
        :total="item.progress.total"
        :percent="item.progress.percent"
      />
    </div>

    <!-- Latest update footer -->
    <div
      v-if="has('latestUpdate')"
      class="border-t border-default bg-default/50 px-4 py-3 text-xs"
    >
      <template v-if="item.latestUpdate">
        <div class="mb-1 flex flex-wrap items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-1.5 text-toned">
            <UAvatar
              v-if="item.latestUpdate.author"
              :src="item.latestUpdate.author.avatar ?? undefined"
              :alt="item.latestUpdate.author.name"
              size="3xs"
            />
            <span class="truncate font-medium">{{ item.latestUpdate.author?.name ?? "Unknown" }}</span>
            <span class="text-dimmed" aria-hidden="true">·</span>
            <span class="shrink-0 font-mono text-dimmed">{{ item.staleness.ageLabel }}</span>
          </div>

          <span
            v-if="item.staleness.isStale && item.staleness.staleLabel"
            class="inline-flex shrink-0 items-center gap-1 text-warning"
          >
            <UIcon name="i-lucide-clock-alert" class="size-3.5 shrink-0" aria-hidden="true" />
            <span>{{ item.staleness.staleLabel }}</span>
          </span>
        </div>

        <p class="line-clamp-2 break-words leading-relaxed text-muted">
          {{ item.latestUpdate.body }}
        </p>
      </template>

      <div v-else class="flex items-center justify-between gap-2">
        <span
          class="inline-flex items-center gap-1.5"
          :class="item.staleness.isStale ? 'text-warning' : 'text-dimmed'"
        >
          <UIcon
            :name="item.staleness.isStale ? 'i-lucide-clock-alert' : 'i-lucide-clock'"
            class="size-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>{{ item.staleness.staleLabel ?? "No updates" }}</span>
        </span>
        <NuxtLink
          :to="path(`projects/${item.project.id}`)"
          class="shrink-0 text-muted hover:text-signal-400 focus-visible:outline-2 focus-visible:outline-primary"
        >
          Post update
        </NuxtLink>
      </div>
    </div>
  </article>
</template>
