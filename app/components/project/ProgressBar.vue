<script setup lang="ts">
const { done, total, percent, showLabel = true } = defineProps<{
  done: number;
  total: number;
  percent: number;
  showLabel?: boolean;
}>();

const clamped = computed(() => Math.max(0, Math.min(100, percent)));
const barColor = computed(() => (total > 0 && clamped.value === 100 ? "bg-success" : "bg-signal-500"));
</script>

<template>
  <div class="min-w-0 space-y-1.5">
    <div v-if="showLabel" class="flex items-center justify-between gap-2 text-xs">
      <span class="text-muted">Progress</span>
      <span v-if="total > 0" class="font-mono text-toned">
        {{ done }}/{{ total }}
        <span class="text-dimmed">({{ clamped }}%)</span>
      </span>
      <span v-else class="font-mono text-dimmed">0 items</span>
    </div>
    <div
      class="h-1 w-full overflow-hidden bg-accented"
      role="progressbar"
      :aria-valuenow="clamped"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="total > 0 ? `${done} of ${total} items done (${clamped}%)` : 'No work items yet'"
    >
      <div
        class="h-full transition-[width] duration-200"
        :class="barColor"
        :style="{ width: `${total > 0 ? clamped : 0}%` }"
      />
    </div>
  </div>
</template>
