<script setup lang="ts">
import { WORK_ITEM_TYPE_DISPLAY, type WorkItemType } from "#shared/utils/planning";

const { type } = defineProps<{ type: WorkItemType }>();
const display = computed(() => WORK_ITEM_TYPE_DISPLAY[type]);
const tone = computed(() => ({
  primary: "text-primary",
  error: "text-error",
  warning: "text-warning",
}[display.value.color as string] ?? "text-muted"));
</script>

<template>
  <UTooltip :text="display.label">
    <UIcon :name="display.icon" class="size-4 shrink-0" :class="tone" role="img" :aria-label="display.label" />
  </UTooltip>
</template>
