<script setup lang="ts">
import type { ProjectUpdate } from "#shared/types/planning";
import { PROJECT_HEALTH_DISPLAY, PROJECT_HEALTHS, type ProjectHealth } from "#shared/utils/planning";
import { apiErrorMessage } from "~/utils/api-error";

const props = defineProps<{
  projectId: string;
  currentHealth: ProjectHealth;
}>();

const emit = defineEmits<{
  posted: [update: ProjectUpdate];
}>();

const { api } = useWorkspace();
const toast = useToast();

const selectedHealth = ref<ProjectHealth>(props.currentHealth);
const body = ref("");
const isSubmitting = ref(false);
const errorMessage = ref<string | null>(null);

watch(() => props.currentHealth, (next) => {
  selectedHealth.value = next;
});

const healthOptions = PROJECT_HEALTHS.map(value => ({
  value,
  ...PROJECT_HEALTH_DISPLAY[value],
}));

const canPost = computed(() => body.value.trim().length > 0 && !isSubmitting.value);

async function submit() {
  if (!canPost.value) return;
  errorMessage.value = null;
  isSubmitting.value = true;
  try {
    const update = await $fetch<ProjectUpdate>(api(`projects/${props.projectId}/updates`), {
      method: "POST",
      body: {
        health: selectedHealth.value,
        body: body.value.trim(),
      },
    });
    body.value = "";
    toast.add({
      title: "Update posted",
      description: `Health set to ${PROJECT_HEALTH_DISPLAY[update.health].label.toLowerCase()}.`,
      color: "success",
    });
    emit("posted", update);
  } catch (cause) {
    errorMessage.value = apiErrorMessage(cause, "Could not post update. Try again.");
  } finally {
    isSubmitting.value = false;
  }
}

function optionClasses(option: (typeof healthOptions)[number], active: boolean) {
  if (!active) {
    return "border-default bg-default text-muted hover:text-highlighted hover:border-accented";
  }
  if (option.color === "error") return "border-error bg-elevated text-error";
  if (option.color === "warning") return "border-warning bg-elevated text-warning";
  return "border-success bg-elevated text-success";
}
</script>

<template>
  <form class="space-y-3 border border-default bg-muted p-4" @submit.prevent="submit">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <label for="project-update-body" class="text-sm font-medium text-highlighted">
        Post status update
      </label>
      <div role="radiogroup" aria-label="Project health" class="flex flex-wrap items-center gap-1.5">
        <button
          v-for="option in healthOptions"
          :key="option.value"
          type="button"
          role="radio"
          :aria-checked="selectedHealth === option.value"
          class="inline-flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary"
          :class="optionClasses(option, selectedHealth === option.value)"
          @click="selectedHealth = option.value"
        >
          <UIcon :name="option.icon" class="size-3.5 shrink-0" aria-hidden="true" />
          <span>{{ option.label }}</span>
        </button>
      </div>
    </div>

    <UTextarea
      id="project-update-body"
      v-model="body"
      class="w-full"
      :rows="3"
      placeholder="What moved forward, what is blocked, or what changed since the last update?"
      maxlength="10000"
    />

    <p v-if="errorMessage" role="alert" class="text-xs text-error">
      {{ errorMessage }}
    </p>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-xs text-muted">
        Posting also sets project health to {{ PROJECT_HEALTH_DISPLAY[selectedHealth].label.toLowerCase() }}.
      </p>
      <UButton
        type="submit"
        color="primary"
        size="sm"
        label="Post update"
        :loading="isSubmitting"
        :disabled="!canPost"
      />
    </div>
  </form>
</template>
