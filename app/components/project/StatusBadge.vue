<script setup lang="ts">
import { PROJECT_STATUS_DISPLAY, type ProjectStatus } from "#shared/utils/planning";

const { status, size = "sm" } = defineProps<{
  status: ProjectStatus;
  size?: "xs" | "sm" | "md";
}>();

const display = computed(() => PROJECT_STATUS_DISPLAY[status]);
</script>

<template>
  <UBadge
    :color="display.color"
    :icon="display.icon"
    :label="display.label"
    :size="size"
    variant="subtle"
  />
</template>
