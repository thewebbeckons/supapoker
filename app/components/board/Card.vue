<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";
import type { WorkItem } from "#shared/types/planning";
import { BOARD_STATUSES, WORK_ITEM_STATUS_DISPLAY, type BoardStatus } from "#shared/utils/planning";
import { formatPoints } from "./-logic";

const props = defineProps<{
  item: WorkItem;
  columnIndex: number;
  columnLength: number;
  isDragging?: boolean;
  isSaving?: boolean;
}>();

const emit = defineEmits<{
  open: [number: number];
  moveToStatus: [status: BoardStatus];
  reorder: [direction: "up" | "down" | "top" | "bottom"];
  moveToBacklog: [];
  dragStart: [event: DragEvent];
  dragOver: [position: "before" | "after", event: DragEvent];
  dragEnd: [event: DragEvent];
}>();

function onDragOver(event: DragEvent) {
  const el = event.currentTarget as HTMLElement | null;
  if (!el) {
    emit("dragOver", "before", event);
    return;
  }
  const rect = el.getBoundingClientRect();
  emit("dragOver", event.clientY > rect.top + rect.height / 2 ? "after" : "before", event);
}

const moveMenuItems = computed<DropdownMenuItem[][]>(() => {
  const otherStatuses = BOARD_STATUSES
    .filter(status => status !== props.item.status)
    .map(status => ({
      label: `Move to ${WORK_ITEM_STATUS_DISPLAY[status].label}`,
      icon: WORK_ITEM_STATUS_DISPLAY[status].icon,
      onSelect: () => emit("moveToStatus", status),
    }));

  const reorderItems: DropdownMenuItem[] = [
    {
      label: "Move up",
      icon: "i-lucide-arrow-up",
      disabled: props.columnIndex <= 0,
      onSelect: () => emit("reorder", "up"),
    },
    {
      label: "Move down",
      icon: "i-lucide-arrow-down",
      disabled: props.columnIndex >= props.columnLength - 1,
      onSelect: () => emit("reorder", "down"),
    },
    {
      label: "Move to top",
      icon: "i-lucide-arrow-up-to-line",
      disabled: props.columnIndex <= 0,
      onSelect: () => emit("reorder", "top"),
    },
    {
      label: "Move to bottom",
      icon: "i-lucide-arrow-down-to-line",
      disabled: props.columnIndex >= props.columnLength - 1,
      onSelect: () => emit("reorder", "bottom"),
    },
  ];

  return [
    otherStatuses,
    reorderItems,
    [
      {
        label: "Open details",
        icon: "i-lucide-panel-right-open",
        onSelect: () => emit("open", props.item.number),
      },
      {
        label: "Return to backlog",
        icon: "i-lucide-layers",
        disabled: props.isSaving,
        onSelect: () => emit("moveToBacklog"),
      },
    ],
  ];
});
</script>

<template>
  <article
    draggable="true"
    class="group relative flex flex-col gap-2 border border-default bg-elevated p-2.5 transition-colors duration-150 hover:border-accented focus-within:border-accented"
    :class="[
      isDragging ? 'opacity-45 border-signal-500' : '',
    ]"
    @dragstart="emit('dragStart', $event)"
    @dragover.prevent="onDragOver"
    @dragend="emit('dragEnd', $event)"
  >
    <div class="flex items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-1.5">
        <WorkTypeIcon :type="item.type" />
        <span class="font-mono text-xs text-dimmed">{{ item.ref }}</span>
        <UIcon
          v-if="isSaving"
          name="i-lucide-loader-circle"
          class="size-3.5 animate-spin text-signal-400"
          aria-label="Saving move"
        />
      </div>

      <UDropdownMenu :items="moveMenuItems" :content="{ align: 'end' }">
        <UButton
          color="neutral"
          variant="ghost"
          size="xs"
          icon="i-lucide-arrow-left-right"
          :aria-label="`Move ${item.ref}`"
          class="text-dimmed hover:text-highlighted focus-visible:text-highlighted"
        />
      </UDropdownMenu>
    </div>

    <button
      type="button"
      class="block w-full cursor-pointer text-start text-sm font-medium leading-snug text-highlighted line-clamp-2 transition-colors hover:text-highlighted/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      @click="emit('open', item.number)"
    >
      {{ item.title }}
    </button>

    <div
      v-if="item.status === 'in_review'"
      class="flex items-center gap-1.5 text-xs text-info"
    >
      <UIcon name="i-lucide-git-pull-request" class="size-3.5 shrink-0" aria-hidden="true" />
      <span>In review</span>
    </div>

    <div class="flex items-center justify-between gap-2 pt-0.5">
      <div class="flex min-w-0 items-center gap-1.5">
        <WorkPriorityIcon :priority="item.priority" />
        <span
          v-if="item.project"
          class="max-w-36 truncate border border-muted bg-muted px-1.5 py-0.5 text-xs text-muted"
          :title="item.project.name"
        >
          {{ item.project.name }}
        </span>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <span
          v-if="item.estimate !== null"
          class="font-mono text-xs text-toned"
          :title="`${formatPoints(item.estimate)} points`"
        >
          {{ formatPoints(item.estimate) }} pts
        </span>
        <UTooltip v-if="item.assignee" :text="item.assignee.name">
          <UAvatar
            :src="item.assignee.avatar ?? undefined"
            :alt="item.assignee.name"
            size="2xs"
          />
        </UTooltip>
      </div>
    </div>
  </article>
</template>
