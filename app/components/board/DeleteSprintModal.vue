<script setup lang="ts">
import type { Sprint } from "#shared/types/planning";
import { apiErrorMessage } from "~/utils/api-error";

const props = defineProps<{
  open: boolean;
  sprint: Sprint | null;
  queuedItemCount: number;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  "deleted": [sprintId: string];
}>();

const { api } = useWorkspace();
const toast = useToast();

const isOpen = computed({
  get: () => props.open,
  set: value => emit("update:open", value),
});

const isDeleting = ref(false);

async function deleteSprint() {
  if (!props.sprint || isDeleting.value) return;
  isDeleting.value = true;
  try {
    const sprintId = props.sprint.id;
    const sprintName = props.sprint.name;
    await $fetch(api(`sprints/${sprintId}`), { method: "DELETE" });
    toast.add({
      title: "Sprint deleted",
      description: sprintName,
      color: "success",
    });
    emit("deleted", sprintId);
    isOpen.value = false;
  } catch (error) {
    toast.add({
      title: "Sprint not deleted",
      description: apiErrorMessage(error, "Try again in a moment."),
      color: "error",
    });
  } finally {
    isDeleting.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="isOpen"
    :title="sprint ? `Delete ${sprint.name}` : 'Delete sprint'"
    description="Only planned sprints can be deleted. This can't be undone."
    :ui="{ content: 'sm:max-w-md' }"
  >
    <template #body>
      <div class="space-y-4">
        <p class="text-sm text-muted text-pretty">
          <template v-if="queuedItemCount > 0">
            This sprint has <span class="font-mono text-highlighted">{{ queuedItemCount }}</span>
            queued {{ queuedItemCount === 1 ? "item" : "items" }}. They will be moved back to the backlog.
          </template>
          <template v-else>
            This planned sprint has no items assigned to it and will be removed permanently.
          </template>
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
            color="error"
            variant="outline"
            label="Delete sprint"
            :loading="isDeleting"
            @click="deleteSprint"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
