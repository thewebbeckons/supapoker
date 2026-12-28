<script setup lang="ts">
import { PROJECT_HEALTH_DISPLAY, type ProjectHealth } from "#shared/utils/planning";

const { health, size = "sm" } = defineProps<{
  health: ProjectHealth;
  size?: "xs" | "sm" | "md";
}>();

const display = computed(() => PROJECT_HEALTH_DISPLAY[health]);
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
