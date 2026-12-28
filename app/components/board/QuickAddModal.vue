<script setup lang="ts">
import type { Sprint, WorkItem } from "#shared/types/planning";
import { apiErrorMessage } from "~/utils/api-error";
import { formatPoints } from "./-logic";

const props = defineProps<{
  open: boolean;
  sprint: Sprint | null;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  "added": [item: WorkItem];
}>();

const { api } = useWorkspace();
const toast = useToast();

const isOpen = computed({
  get: () => props.open,
  set: value => emit("update:open", value),
});

const search = ref("");
const backlogItems = ref<WorkItem[]>([]);
const isLoading = ref(false);
const errorMessage = ref<string | null>(null);
const addingIds = ref<Set<string>>(new Set());

async function loadBacklog() {
  isLoading.value = true;
  errorMessage.value = null;
  try {
    backlogItems.value = await $fetch<WorkItem[]>(api("items?status=backlog"));
  } catch (error) {
    errorMessage.value = apiErrorMessage(error, "Could not load backlog items.");
  } finally {
    isLoading.value = false;
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      search.value = "";
      void loadBacklog();
    }
  },
);

const filteredItems = computed(() => {
  const query = search.value.trim().toLowerCase();
  if (!query) return backlogItems.value;
  return backlogItems.value.filter(item =>
    item.ref.toLowerCase().includes(query)
    || item.title.toLowerCase().includes(query)
    || (item.project?.name.toLowerCase().includes(query) ?? false)
    || (item.assignee?.name.toLowerCase().includes(query) ?? false),
  );
});

const unestimatedCount = computed(() =>
  filteredItems.value.filter(item => item.estimate === null).length,
);

async function addItemToSprint(item: WorkItem) {
  if (!props.sprint || addingIds.value.has(item.id)) return;
  const nextSet = new Set(addingIds.value);
  nextSet.add(item.id);
  addingIds.value = nextSet;

  try {
    const updated = await $fetch<WorkItem>(api(`items/${item.id}`), {
      method: "PATCH",
      body: {
        sprintId: props.sprint.id,
        status: "todo",
      },
    });
    backlogItems.value = backlogItems.value.filter(existing => existing.id !== item.id);
    emit("added", updated);
  } catch (error) {
    toast.add({
      title: `Could not add ${item.ref}`,
      description: apiErrorMessage(error, "Try again in a moment."),
      color: "error",
    });
  } finally {
    const cleanup = new Set(addingIds.value);
    cleanup.delete(item.id);
    addingIds.value = cleanup;
  }
}
</script>

<template>
  <UModal
    v-model:open="isOpen"
    :title="sprint ? `Add to ${sprint.name}` : 'Add from backlog'"
    description="Pull accepted backlog items into the active sprint."
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <div class="space-y-3">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Search by ref, title, or project"
            aria-label="Search backlog items"
            class="flex-1"
            autofocus
          />
          <span
            v-if="unestimatedCount > 0 && !isLoading"
            class="shrink-0 font-mono text-xs text-warning"
          >
            {{ unestimatedCount }} unestimated
          </span>
        </div>

        <div v-if="isLoading" class="space-y-2">
          <USkeleton v-for="n in 5" :key="n" class="h-11 w-full" />
        </div>

        <div v-else-if="errorMessage" class="flex items-center justify-between gap-3 border border-default p-3" role="alert">
          <p class="text-sm text-muted">{{ errorMessage }}</p>
          <UButton color="neutral" variant="outline" size="xs" label="Try again" @click="loadBacklog" />
        </div>

        <div
          v-else-if="!backlogItems.length"
          class="dotted border border-default px-4 py-10 text-center text-sm text-muted"
        >
          No accepted items in the backlog right now.
        </div>

        <div
          v-else-if="!filteredItems.length"
          class="dotted border border-default px-4 py-10 text-center text-sm text-muted"
        >
          No backlog items match "{{ search.trim() }}".
        </div>

        <ul v-else class="max-h-[55vh] divide-y divide-default overflow-y-auto border border-default">
          <li
            v-for="item in filteredItems"
            :key="item.id"
            class="flex items-center gap-2.5 bg-elevated px-3 py-2.5"
            :class="item.estimate === null ? 'border-s-2 border-s-warning' : ''"
          >
            <WorkTypeIcon :type="item.type" />
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <span class="shrink-0 font-mono text-xs text-dimmed">{{ item.ref }}</span>
                <span class="truncate text-sm font-medium text-highlighted">{{ item.title }}</span>
              </div>
              <div class="mt-0.5 flex flex-wrap items-center gap-2">
                <WorkPriorityIcon :priority="item.priority" />
                <span v-if="item.project" class="truncate text-xs text-muted">{{ item.project.name }}</span>
                <UBadge
                  v-if="item.estimate === null"
                  color="warning"
                  variant="subtle"
                  size="xs"
                  label="No estimate"
                />
                <span v-else class="font-mono text-xs text-toned">
                  {{ formatPoints(item.estimate) }} pts
                </span>
              </div>
            </div>

            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-plus"
              label="Add"
              :aria-label="`Add ${item.ref} to sprint`"
              :loading="addingIds.has(item.id)"
              @click="addItemToSprint(item)"
            />
          </li>
        </ul>
      </div>
    </template>
  </UModal>
</template>
