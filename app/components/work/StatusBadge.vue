<script setup lang="ts">
import { WORK_ITEM_STATUS_DISPLAY, type WorkItemStatus } from "#shared/utils/planning";

const { status } = defineProps<{ status: WorkItemStatus }>();
const display = computed(() => WORK_ITEM_STATUS_DISPLAY[status]);
</script>

<template>
  <UBadge :color="display.color" :icon="display.icon" :label="display.label" />
</template>
