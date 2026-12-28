<script setup lang="ts">
import type { WorkItem } from "#shared/types/planning";
import { WORK_ITEM_STATUS_DISPLAY, type BoardStatus } from "#shared/utils/planning";
import { computeColumnSummary, formatPoints } from "./-logic";

const props = defineProps<{
  status: BoardStatus;
  items: WorkItem[];
  draggingItemId: string | null;
  dropTargetIndex: number | null;
  savingItemIds: ReadonlySet<string>;
}>();

const emit = defineEmits<{
  openItem: [number: number];
  moveItemToStatus: [item: WorkItem, status: BoardStatus];
  reorderItem: [item: WorkItem, direction: "up" | "down" | "top" | "bottom"];
  moveItemToBacklog: [item: WorkItem];
  dragStart: [item: WorkItem, event: DragEvent];
  dragOverColumn: [status: BoardStatus, targetIndex: number, event: DragEvent];
  dropOnColumn: [status: BoardStatus, event: DragEvent];
  dragEnd: [];
}>();

const display = computed(() => WORK_ITEM_STATUS_DISPLAY[props.status]);
const summary = computed(() => computeColumnSummary(props.items));

const statusIconTone = computed(() => ({
  todo: "text-muted",
  in_progress: "text-signal-400",
  in_review: "text-info",
  done: "text-success",
}[props.status]));

function handleCardDragOver(index: number, position: "before" | "after", event: DragEvent) {
  emit("dragOverColumn", props.status, position === "after" ? index + 1 : index, event);
}

function handleBodyDragOver(event: DragEvent) {
  if (event.target === event.currentTarget) {
    emit("dragOverColumn", props.status, props.items.length, event);
  }
}
</script>

<template>
  <section
    :aria-label="`${display.label} column`"
    class="flex h-full min-h-0 w-[85vw] max-w-[20rem] shrink-0 snap-start flex-col border bg-muted transition-colors duration-150 lg:w-auto lg:max-w-none lg:shrink"
    :class="dropTargetIndex !== null ? 'border-signal-500' : 'border-default'"
  >
    <header class="flex shrink-0 items-center justify-between gap-2 border-b border-default px-3 py-2.5">
      <div class="flex min-w-0 items-center gap-2">
        <UIcon :name="display.icon" class="size-4 shrink-0" :class="statusIconTone" aria-hidden="true" />
        <h2 class="truncate text-sm font-medium text-highlighted">{{ display.label }}</h2>
      </div>
      <div class="flex shrink-0 items-center gap-2 font-mono text-xs">
        <span class="text-muted">{{ summary.count }}</span>
        <span class="text-dimmed">{{ formatPoints(summary.points) }} pts</span>
      </div>
    </header>

    <div
      class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2"
      @dragover.prevent="handleBodyDragOver"
      @drop.prevent="emit('dropOnColumn', status, $event)"
    >
      <template v-if="items.length">
        <div v-for="(item, index) in items" :key="item.id" class="flex flex-col gap-2">
          <div
            v-if="dropTargetIndex === index"
            class="h-0.5 w-full bg-signal-500"
            aria-hidden="true"
          />
          <BoardCard
            :item="item"
            :column-index="index"
            :column-length="items.length"
            :is-dragging="draggingItemId === item.id"
            :is-saving="savingItemIds.has(item.id)"
            @open="emit('openItem', $event)"
            @move-to-status="emit('moveItemToStatus', item, $event)"
            @reorder="emit('reorderItem', item, $event)"
            @move-to-backlog="emit('moveItemToBacklog', item)"
            @drag-start="emit('dragStart', item, $event)"
            @drag-over="(position, event) => handleCardDragOver(index, position, event)"
            @drag-end="emit('dragEnd')"
          />
        </div>
        <div
          v-if="dropTargetIndex === items.length"
          class="h-0.5 w-full bg-signal-500"
          aria-hidden="true"
        />
      </template>

      <div
        v-else
        class="dotted flex flex-1 flex-col items-center justify-center border border-dashed px-3 py-8 text-center text-xs transition-colors"
        :class="dropTargetIndex !== null ? 'border-signal-500 text-signal-400' : 'border-muted text-dimmed'"
        @dragover.prevent="emit('dragOverColumn', status, 0, $event)"
        @drop.prevent="emit('dropOnColumn', status, $event)"
      >
        {{ draggingItemId ? "Drop here" : "No items" }}
      </div>
    </div>
  </section>
</template>
