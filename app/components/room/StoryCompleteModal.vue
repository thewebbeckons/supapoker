<script setup lang="ts">
import type { Story } from "~/types/room";
import { nearestEstimate } from "../poker/estimate";

const props = defineProps<{ story: Story | null; cards: string[] }>();
const open = defineModel<boolean>();
const emit = defineEmits<{ confirm: [estimate: number | null] }>();
const estimate = ref("");

watch([open, () => props.story?.id], () => {
  estimate.value = String(nearestEstimate(props.story?.voteAverage ?? null, props.cards) ?? "");
});

function confirm() {
  emit("confirm", estimate.value === "" ? null : Number(estimate.value));
  open.value = false;
}
</script>

<template>
  <UModal v-model:open="open" title="Complete story" description="Completed stories can’t be edited or activated again.">
    <template #body>
      <form class="space-y-5" @submit.prevent="confirm">
        <p class="wrap-anywhere">{{ story?.title }}</p>
        <p v-if="story?.voteAverage != null" class="text-sm text-muted">Vote average {{ story.voteAverage }}</p>
        <UFormField label="Final estimate" help="Leave blank to complete without an estimate.">
          <UInput v-model="estimate" type="number" min="0" step="any" class="w-full" />
        </UFormField>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="open = false" />
          <UButton label="Complete story" type="submit" />
        </div>
      </form>
    </template>
  </UModal>
</template>
