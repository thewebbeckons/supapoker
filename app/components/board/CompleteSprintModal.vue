<script setup lang="ts">
import type { Sprint } from "#shared/types/planning";
import type { CompleteSprintResponse } from "~~/server/api/workspaces/[workspace]/sprints/[sprintId]/complete.post";
import { apiErrorMessage } from "~/utils/api-error";
import { formatPoints, formatShortDate } from "./-logic";

const props = defineProps<{
  open: boolean;
  sprint: Sprint | null;
  doneCount: number;
  donePoints: number;
  unfinishedCount: number;
  plannedSprints: Sprint[];
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  "completed": [result: CompleteSprintResponse];
}>();

const { api } = useWorkspace();
const toast = useToast();

const isOpen = computed({
  get: () => props.open,
  set: value => emit("update:open", value),
});

const BACKLOG_VALUE = "__backlog__";
const destination = ref<string>(BACKLOG_VALUE);
const isCompleting = ref(false);

watch(
  () => props.open,
  (open) => {
    if (open) {
      destination.value = BACKLOG_VALUE;
    }
  },
);

const destinationOptions = computed(() => [
  {
    label: "Backlog",
    value: BACKLOG_VALUE,
    description: "Return unfinished items to the backlog for future planning.",
  },
  ...props.plannedSprints.map((planned) => {
    const start = formatShortDate(planned.startsOn);
    const end = formatShortDate(planned.endsOn);
    const dates = start && end ? `${start} – ${end}` : start ? `Starts ${start}` : "Planned sprint";
    return {
      label: planned.name,
      value: planned.id,
      description: planned.goal ? `${dates} · ${planned.goal}` : dates,
    };
  }),
]);

async function completeSprint() {
  if (!props.sprint || isCompleting.value) return;
  isCompleting.value = true;
  try {
    const moveUnfinishedToSprintId = destination.value === BACKLOG_VALUE ? null : destination.value;
    const result = await $fetch<CompleteSprintResponse>(api(`sprints/${props.sprint.id}/complete`), {
      method: "POST",
      body: { moveUnfinishedToSprintId },
    });

    const targetName = moveUnfinishedToSprintId
      ? props.plannedSprints.find(s => s.id === moveUnfinishedToSprintId)?.name ?? "planned sprint"
      : "backlog";

    const details = result.movedCount > 0
      ? `${result.completedCount} done, ${result.movedCount} moved to ${targetName}.`
      : `${result.completedCount} ${result.completedCount === 1 ? "item" : "items"} completed.`;

    toast.add({
      title: `${result.sprint.name} completed`,
      description: details,
      color: "success",
    });

    emit("completed", result);
    isOpen.value = false;
  } catch (error) {
    toast.add({
      title: "Sprint not completed",
      description: apiErrorMessage(error, "Try again in a moment."),
      color: "error",
    });
  } finally {
    isCompleting.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="isOpen"
    :title="sprint ? `Complete ${sprint.name}` : 'Complete sprint'"
    description="Finished items stay recorded on this sprint."
    :ui="{ content: 'sm:max-w-lg' }"
  >
    <template #body>
      <div class="space-y-5">
        <div class="grid grid-cols-2 gap-px border border-default bg-default">
          <div class="bg-elevated p-3">
            <div class="text-xs text-muted">Done</div>
            <div class="mt-1 font-mono text-base text-highlighted">
              {{ doneCount }} {{ doneCount === 1 ? "item" : "items" }}
            </div>
            <div class="font-mono text-xs text-dimmed">
              {{ formatPoints(donePoints) }} pts
            </div>
          </div>
          <div class="bg-elevated p-3">
            <div class="text-xs text-muted">Unfinished</div>
            <div class="mt-1 font-mono text-base" :class="unfinishedCount > 0 ? 'text-warning' : 'text-highlighted'">
              {{ unfinishedCount }} {{ unfinishedCount === 1 ? "item" : "items" }}
            </div>
            <div class="text-xs text-dimmed">
              {{ unfinishedCount > 0 ? "Will be moved" : "Everything finished" }}
            </div>
          </div>
        </div>

        <UFormField
          v-if="unfinishedCount > 0"
          :label="`Move ${unfinishedCount} unfinished ${unfinishedCount === 1 ? 'item' : 'items'} to`"
        >
          <URadioGroup
            v-model="destination"
            :items="destinationOptions"
            value-key="value"
            variant="table"
          />
        </UFormField>

        <p v-else class="text-sm text-muted">
          All items in this sprint are done. Completing it will archive the sprint as a read-only summary.
        </p>

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            type="button"
            color="neutral"
            variant="ghost"
            label="Cancel"
            @click="isOpen = false"
          />
          <UButton
            type="button"
            color="primary"
            label="Complete sprint"
            :loading="isCompleting"
            @click="completeSprint"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
