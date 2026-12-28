<script setup lang="ts">
import type { Sprint, WorkItem } from "#shared/types/planning";
import type { SprintSummary } from "~~/server/api/workspaces/[workspace]/sprints/summaries.get";
import { apiErrorMessage } from "~/utils/api-error";
import { formatPoints, formatShortDate } from "./-logic";

const props = defineProps<{
  open: boolean;
  sprint: Sprint | null;
  summary: SprintSummary | null;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  "openItem": [number: number];
}>();

const { api } = useWorkspace();

const isOpen = computed({
  get: () => props.open,
  set: value => emit("update:open", value),
});

const items = ref<WorkItem[]>([]);
const isLoading = ref(false);
const errorMessage = ref<string | null>(null);

async function loadItems() {
  if (!props.sprint) return;
  isLoading.value = true;
  errorMessage.value = null;
  try {
    items.value = await $fetch<WorkItem[]>(api(`items?sprintId=${encodeURIComponent(props.sprint.id)}`));
  } catch (error) {
    errorMessage.value = apiErrorMessage(error, "Could not load sprint items.");
  } finally {
    isLoading.value = false;
  }
}

watch(
  () => [props.open, props.sprint?.id] as const,
  ([open, sprintId]) => {
    if (open && sprintId) {
      void loadItems();
    } else if (!open) {
      items.value = [];
      errorMessage.value = null;
    }
  },
);

const doneItemsCount = computed(() =>
  props.summary?.doneItems ?? items.value.filter(i => i.status === "done").length,
);

const donePointsTotal = computed(() =>
  props.summary?.donePoints
  ?? items.value.reduce((sum, item) => sum + (item.status === "done" && item.estimate !== null ? item.estimate : 0), 0),
);

const dateRangeLabel = computed(() => {
  if (!props.sprint) return null;
  const start = formatShortDate(props.sprint.startsOn);
  const end = formatShortDate(props.sprint.endsOn);
  if (start && end) return `${start} – ${end}`;
  if (start) return `Started ${start}`;
  if (end) return `Ended ${end}`;
  return null;
});

function selectItem(number: number) {
  isOpen.value = false;
  emit("openItem", number);
}
</script>

<template>
  <UModal
    v-model:open="isOpen"
    :title="sprint?.name ?? 'Completed sprint'"
    description="Read-only sprint summary."
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <div class="space-y-4">
        <p v-if="sprint?.goal" class="text-sm text-muted text-pretty">
          {{ sprint.goal }}
        </p>

        <div class="grid grid-cols-2 gap-px border border-default bg-default sm:grid-cols-3">
          <div class="bg-elevated p-3">
            <div class="text-xs text-muted">Items done</div>
            <div class="mt-1 font-mono text-base text-highlighted">{{ doneItemsCount }}</div>
          </div>
          <div class="bg-elevated p-3">
            <div class="text-xs text-muted">Points done</div>
            <div class="mt-1 font-mono text-base text-highlighted">{{ formatPoints(donePointsTotal) }} pts</div>
          </div>
          <div class="col-span-2 bg-elevated p-3 sm:col-span-1">
            <div class="text-xs text-muted">Schedule</div>
            <div class="mt-1 font-mono text-xs text-toned">{{ dateRangeLabel ?? "No dates set" }}</div>
          </div>
        </div>

        <div v-if="isLoading" class="space-y-2">
          <USkeleton v-for="n in 4" :key="n" class="h-10 w-full" />
        </div>

        <div v-else-if="errorMessage" class="flex items-center justify-between gap-3 border border-default p-3" role="alert">
          <p class="text-sm text-muted">{{ errorMessage }}</p>
          <UButton color="neutral" variant="outline" size="xs" label="Try again" @click="loadItems" />
        </div>

        <p v-else-if="!items.length" class="dotted border border-default px-4 py-8 text-center text-sm text-dimmed">
          No items were finished in this sprint.
        </p>

        <ul v-else class="max-h-[45vh] divide-y divide-default overflow-y-auto border border-default">
          <li v-for="item in items" :key="item.id">
            <button
              type="button"
              class="flex w-full cursor-pointer items-center gap-2.5 bg-elevated px-3 py-2.5 text-start transition-colors hover:bg-accented focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primary"
              @click="selectItem(item.number)"
            >
              <WorkTypeIcon :type="item.type" />
              <span class="shrink-0 font-mono text-xs text-dimmed">{{ item.ref }}</span>
              <span class="min-w-0 flex-1 truncate text-sm text-highlighted">{{ item.title }}</span>
              <span v-if="item.project" class="hidden max-w-32 truncate border border-muted bg-muted px-1.5 py-0.5 text-xs text-muted sm:inline-block">
                {{ item.project.name }}
              </span>
              <span v-if="item.estimate !== null" class="shrink-0 font-mono text-xs text-toned">
                {{ formatPoints(item.estimate) }} pts
              </span>
              <UAvatar
                v-if="item.assignee"
                :src="item.assignee.avatar ?? undefined"
                :alt="item.assignee.name"
                size="2xs"
              />
            </button>
          </li>
        </ul>
      </div>
    </template>
  </UModal>
</template>
