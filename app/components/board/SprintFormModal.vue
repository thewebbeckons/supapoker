<script setup lang="ts">
import type { Sprint } from "#shared/types/planning";
import { apiErrorMessage } from "~/utils/api-error";
import { validateSprintDateRange } from "./-logic";

const props = defineProps<{
  open: boolean;
  sprint: Sprint | null;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  "saved": [sprint: Sprint];
}>();

const { api } = useWorkspace();
const toast = useToast();

const isOpen = computed({
  get: () => props.open,
  set: value => emit("update:open", value),
});

const isEdit = computed(() => Boolean(props.sprint));

const name = ref("");
const goal = ref("");
const startsOn = ref("");
const endsOn = ref("");
const isSaving = ref(false);

watch(
  () => [props.open, props.sprint] as const,
  ([open, sprint]) => {
    if (!open) return;
    name.value = sprint?.name ?? "";
    goal.value = sprint?.goal ?? "";
    startsOn.value = sprint?.startsOn ?? "";
    endsOn.value = sprint?.endsOn ?? "";
  },
  { immediate: true },
);

const dateError = computed(() =>
  validateSprintDateRange(startsOn.value.trim() || null, endsOn.value.trim() || null),
);

const canSubmit = computed(() => name.value.trim().length > 0 && !dateError.value && !isSaving.value);

async function submit() {
  if (!canSubmit.value) return;
  isSaving.value = true;
  try {
    const payload = {
      name: name.value.trim(),
      goal: goal.value.trim() || null,
      startsOn: startsOn.value.trim() || null,
      endsOn: endsOn.value.trim() || null,
    };

    const saved = props.sprint
      ? await $fetch<Sprint>(api(`sprints/${props.sprint.id}`), {
          method: "PATCH",
          body: payload,
        })
      : await $fetch<Sprint>(api("sprints"), {
          method: "POST",
          body: payload,
        });

    toast.add({
      title: props.sprint ? "Sprint updated" : "Sprint created",
      description: saved.name,
      color: "success",
    });
    emit("saved", saved);
    isOpen.value = false;
  } catch (error) {
    toast.add({
      title: props.sprint ? "Sprint not updated" : "Sprint not created",
      description: apiErrorMessage(error, "Try again in a moment."),
      color: "error",
    });
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="isOpen"
    :title="isEdit ? 'Edit sprint' : 'New sprint'"
    :description="isEdit ? 'Update the sprint name, goal, or schedule.' : 'Plan a new sprint for this workspace.'"
    :ui="{ content: 'sm:max-w-lg' }"
  >
    <template #body>
      <form class="space-y-4" @submit.prevent="submit">
        <UFormField label="Name" required>
          <UInput
            v-model="name"
            class="w-full"
            placeholder="Sprint 12"
            maxlength="120"
            autofocus
          />
        </UFormField>

        <UFormField label="Goal">
          <UTextarea
            v-model="goal"
            class="w-full"
            :rows="3"
            maxlength="2000"
            placeholder="What should be shipped by the end of this sprint?"
          />
        </UFormField>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <UFormField label="Start date">
            <UInput
              v-model="startsOn"
              type="date"
              class="w-full font-mono"
            />
          </UFormField>

          <UFormField label="End date" :error="dateError ?? undefined">
            <UInput
              v-model="endsOn"
              type="date"
              class="w-full font-mono"
            />
          </UFormField>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            type="button"
            color="neutral"
            variant="ghost"
            label="Cancel"
            @click="isOpen = false"
          />
          <UButton
            type="submit"
            color="primary"
            :label="isEdit ? 'Save changes' : 'Create sprint'"
            :loading="isSaving"
            :disabled="!canSubmit"
          />
        </div>
      </form>
    </template>
  </UModal>
</template>
