<script setup lang="ts">
import type { ProjectRef, TimeEntry, WorkItem } from "#shared/types/planning";
import {
  formatDurationDetailed,
  formatShortDayLabel,
  isValidDateString,
  parseDurationInput,
} from "./-helpers";

export interface TimeEntryFormPayload {
  entryId: string | null;
  entryDate: string;
  durationSeconds: number;
  projectId: string;
  workItemId: string | null;
  note: string | null;
}

const NONE_ITEM_VALUE = "__none__";

const props = defineProps<{
  open: boolean;
  initialDate: string;
  initialProjectId?: string | null;
  initialWorkItemId?: string | null;
  cellEntries?: TimeEntry[];
  projects: ProjectRef[];
  workItems: WorkItem[];
  saving: boolean;
  deleting: boolean;
  error: string | null;
}>();

const emit = defineEmits<{
  (e: "update:open", value: boolean): void;
  (e: "save", payload: TimeEntryFormPayload): void;
  (e: "delete", entryId: string): void;
}>();

const isOpen = computed({
  get: () => props.open,
  set: value => emit("update:open", value),
});

const selectedEntryId = ref<string | null>(null);
const durationInput = ref("");
const entryDate = ref("");
const projectId = ref("");
const workItemSelection = ref(NONE_ITEM_VALUE);
const note = ref("");
const confirmDelete = ref(false);

const cellEntriesList = computed(() => props.cellEntries ?? []);

const selectedEntry = computed(() =>
  selectedEntryId.value
    ? cellEntriesList.value.find(entry => entry.id === selectedEntryId.value) ?? null
    : null,
);

const isEditing = computed(() => Boolean(selectedEntry.value));

const parsedDuration = computed(() => parseDurationInput(durationInput.value));

const projectSelectItems = computed(() =>
  props.projects.map(project => ({
    label: project.kind === "asset" ? `${project.name} (Asset)` : project.name,
    value: project.id,
  })),
);

const availableWorkItems = computed(() => {
  if (!projectId.value) return props.workItems;
  return props.workItems.filter(
    item => item.project === null || item.project.id === projectId.value,
  );
});

const workItemSelectItems = computed(() => [
  { label: "No work item", value: NONE_ITEM_VALUE },
  ...availableWorkItems.value.map(item => ({
    label: `${item.ref} · ${item.title}`,
    value: item.id,
  })),
]);

const canSubmit = computed(() =>
  !props.saving
  && !props.deleting
  && parsedDuration.value.ok
  && isValidDateString(entryDate.value)
  && Boolean(projectId.value),
);

function populateForNew() {
  selectedEntryId.value = null;
  durationInput.value = "";
  entryDate.value = props.initialDate;
  projectId.value = props.initialProjectId || props.projects[0]?.id || "";
  workItemSelection.value = props.initialWorkItemId || NONE_ITEM_VALUE;
  note.value = "";
  confirmDelete.value = false;
}

function populateFromEntry(entry: TimeEntry) {
  selectedEntryId.value = entry.id;
  durationInput.value = entry.durationSeconds !== null ? formatDurationDetailed(entry.durationSeconds) : "";
  entryDate.value = entry.entryDate;
  projectId.value = entry.project.id;
  workItemSelection.value = entry.workItem?.id ?? NONE_ITEM_VALUE;
  note.value = entry.note ?? "";
  confirmDelete.value = false;
}

watch(
  () => props.open,
  (open) => {
    if (!open) {
      confirmDelete.value = false;
      return;
    }
    const first = cellEntriesList.value[0];
    if (first) {
      populateFromEntry(first);
    } else {
      populateForNew();
    }
  },
  { immediate: true },
);

// Clear work item selection if switching to a project that conflicts with the item's project.
watch(projectId, (nextProjectId) => {
  if (workItemSelection.value === NONE_ITEM_VALUE) return;
  const item = props.workItems.find(candidate => candidate.id === workItemSelection.value);
  if (item?.project && item.project.id !== nextProjectId) {
    workItemSelection.value = NONE_ITEM_VALUE;
  }
});

function handleSubmit() {
  if (!canSubmit.value || !parsedDuration.value.ok) return;
  emit("save", {
    entryId: selectedEntryId.value,
    entryDate: entryDate.value,
    durationSeconds: parsedDuration.value.seconds,
    projectId: projectId.value,
    workItemId: workItemSelection.value === NONE_ITEM_VALUE ? null : workItemSelection.value,
    note: note.value.trim() || null,
  });
}

function handleDeleteClick() {
  if (!selectedEntryId.value) return;
  if (!confirmDelete.value) {
    confirmDelete.value = true;
    return;
  }
  emit("delete", selectedEntryId.value);
}

const modalTitle = computed(() => (isEditing.value ? "Edit time entry" : "Log time"));
const modalDescription = computed(() =>
  isValidDateString(entryDate.value)
    ? formatShortDayLabel(entryDate.value)
    : "Enter duration and project.",
);
</script>

<template>
  <UModal
    v-model:open="isOpen"
    :title="modalTitle"
    :description="modalDescription"
    :ui="{ content: 'sm:max-w-lg' }"
  >
    <template #body>
      <div class="space-y-4">
        <!-- Switcher when clicking a cell that already has entries -->
        <div v-if="cellEntriesList.length > 0" class="border border-default bg-elevated">
          <div class="flex items-center justify-between border-b border-default px-3 py-2">
            <span class="text-xs font-medium text-muted">
              Entries on {{ isValidDateString(initialDate) ? formatShortDayLabel(initialDate) : initialDate }}
            </span>
            <UButton
              color="neutral"
              variant="ghost"
              size="xs"
              icon="i-lucide-plus"
              label="Add another"
              :disabled="saving || deleting"
              :class="!selectedEntryId ? 'text-signal-400' : ''"
              @click="populateForNew"
            />
          </div>
          <ul class="divide-y divide-default" role="list">
            <li v-for="entry in cellEntriesList" :key="entry.id">
              <button
                type="button"
                class="flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
                :class="selectedEntryId === entry.id ? 'bg-muted text-highlighted' : 'text-muted'"
                @click="populateFromEntry(entry)"
              >
                <span class="min-w-0 truncate">
                  <span class="font-medium text-highlighted">{{ entry.project.name }}</span>
                  <span v-if="entry.workItem" class="ms-1.5 font-mono text-toned">{{ entry.workItem.ref }}</span>
                  <span v-if="entry.note" class="ms-1.5 text-dimmed">{{ entry.note }}</span>
                </span>
                <span class="shrink-0 font-mono text-highlighted">
                  {{ entry.durationSeconds !== null ? formatDurationDetailed(entry.durationSeconds) : "Running" }}
                </span>
              </button>
            </li>
          </ul>
        </div>

        <form class="space-y-4" @submit.prevent="handleSubmit">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <UFormField label="Duration" name="duration" required>
              <UInput
                v-model="durationInput"
                placeholder="1h 30m, 1:30, 1.5, or 90m"
                autocomplete="off"
                autofocus
                class="w-full font-mono"
              />
              <template #hint>
                <span class="text-xs text-dimmed">1m to 24h</span>
              </template>
              <template #help>
                <span v-if="durationInput.trim() && parsedDuration.ok" class="text-xs text-muted">
                  Understood as
                  <span class="font-mono text-signal-400">{{ parsedDuration.formatted }}</span>
                </span>
                <span v-else-if="durationInput.trim() && !parsedDuration.ok" class="text-xs text-error" role="status">
                  {{ parsedDuration.error }}
                </span>
                <span v-else class="text-xs text-dimmed">
                  Accepts formats like 1h 30m, 1:30, 1.5, or 90m.
                </span>
              </template>
            </UFormField>

            <UFormField label="Date" name="entryDate" required>
              <UInput
                v-model="entryDate"
                type="date"
                class="w-full font-mono"
              />
            </UFormField>
          </div>

          <UFormField label="Project or asset" name="projectId" required>
            <USelect
              v-if="projectSelectItems.length > 0"
              v-model="projectId"
              :items="projectSelectItems"
              value-key="value"
              placeholder="Select a project or asset"
              class="w-full"
            />
            <p v-else class="border border-default bg-elevated px-3 py-2 text-xs text-muted">
              Create a project or asset in this workspace before logging time.
            </p>
          </UFormField>

          <UFormField label="Work item" name="workItemId">
            <USelect
              v-model="workItemSelection"
              :items="workItemSelectItems"
              value-key="value"
              placeholder="No work item"
              class="w-full"
            />
          </UFormField>

          <UFormField label="Note" name="note">
            <UTextarea
              v-model="note"
              :rows="2"
              :maxlength="1000"
              placeholder="What did you work on?"
              class="w-full"
            />
          </UFormField>

          <p v-if="error" class="border border-error/40 bg-elevated px-3 py-2 text-xs text-error" role="alert">
            {{ error }}
          </p>

          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-default pt-4">
            <div>
              <template v-if="isEditing">
                <div v-if="confirmDelete" class="flex items-center gap-1.5">
                  <UButton
                    type="button"
                    color="neutral"
                    variant="outline"
                    size="sm"
                    label="Confirm delete"
                    class="border-error/60 text-error"
                    :loading="deleting"
                    :disabled="saving"
                    @click="handleDeleteClick"
                  />
                  <UButton
                    type="button"
                    color="neutral"
                    variant="ghost"
                    size="sm"
                    label="Keep"
                    :disabled="deleting"
                    @click="confirmDelete = false"
                  />
                </div>
                <UButton
                  v-else
                  type="button"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  icon="i-lucide-trash-2"
                  label="Delete"
                  class="text-muted hover:text-error"
                  :disabled="saving || deleting"
                  @click="handleDeleteClick"
                />
              </template>
            </div>

            <div class="flex items-center gap-2">
              <UButton
                type="button"
                color="neutral"
                variant="outline"
                label="Cancel"
                :disabled="saving || deleting"
                @click="isOpen = false"
              />
              <UButton
                type="submit"
                color="primary"
                :label="isEditing ? 'Save entry' : 'Log time'"
                :loading="saving"
                :disabled="!canSubmit"
              />
            </div>
          </div>
        </form>
      </div>
    </template>
  </UModal>
</template>
