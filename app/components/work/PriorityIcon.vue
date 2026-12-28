<script setup lang="ts">
import { WORK_ITEM_PRIORITY_DISPLAY, type WorkItemPriority } from "#shared/utils/planning";

const { priority } = defineProps<{ priority: WorkItemPriority }>();
const display = computed(() => WORK_ITEM_PRIORITY_DISPLAY[priority]);
const tone = computed(() => ({
  error: "text-error",
  warning: "text-warning",
}[display.value.color as string] ?? "text-muted"));
</script>

<template>
  <UTooltip :text="display.label">
    <UIcon :name="display.icon" class="size-4 shrink-0" :class="tone" role="img" :aria-label="display.label" />
  </UTooltip>
</template>
