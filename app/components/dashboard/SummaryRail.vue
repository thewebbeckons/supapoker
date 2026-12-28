<script setup lang="ts">
export type DashboardHealthFilter = "all" | "off_track" | "at_risk" | "on_track" | "stale";

const props = defineProps<{
  total: number;
  offTrack: number;
  atRisk: number;
  onTrack: number;
  stale: number;
  modelValue: DashboardHealthFilter;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: DashboardHealthFilter];
}>();

interface FilterItem {
  value: DashboardHealthFilter;
  label: string;
  count: number;
  icon: string;
  toneClass: string;
}

const filters = computed<FilterItem[]>(() => [
  {
    value: "all",
    label: "Tracked",
    count: props.total,
    icon: "i-lucide-layers",
    toneClass: "text-toned",
  },
  {
    value: "off_track",
    label: "Off track",
    count: props.offTrack,
    icon: "i-lucide-trending-down",
    toneClass: props.offTrack > 0 ? "text-error" : "text-dimmed",
  },
  {
    value: "at_risk",
    label: "At risk",
    count: props.atRisk,
    icon: "i-lucide-triangle-alert",
    toneClass: props.atRisk > 0 ? "text-warning" : "text-dimmed",
  },
  {
    value: "on_track",
    label: "On track",
    count: props.onTrack,
    icon: "i-lucide-trending-up",
    toneClass: props.onTrack > 0 ? "text-success" : "text-dimmed",
  },
  {
    value: "stale",
    label: "Stale",
    count: props.stale,
    icon: "i-lucide-clock-alert",
    toneClass: props.stale > 0 ? "text-warning" : "text-dimmed",
  },
]);

function toggle(value: DashboardHealthFilter) {
  emit("update:modelValue", props.modelValue === value && value !== "all" ? "all" : value);
}
</script>

<template>
  <div
    role="group"
    aria-label="Filter tracked projects by health"
    class="flex flex-wrap items-center divide-x divide-default border border-default bg-muted"
  >
    <button
      v-for="item in filters"
      :key="item.value"
      type="button"
      :aria-pressed="modelValue === item.value"
      class="relative inline-flex cursor-pointer items-center gap-2 px-3 py-2 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-primary"
      :class="modelValue === item.value
        ? 'bg-elevated text-highlighted'
        : 'text-muted hover:bg-elevated/50 hover:text-highlighted'"
      @click="toggle(item.value)"
    >
      <UIcon :name="item.icon" class="size-3.5 shrink-0" :class="item.toneClass" aria-hidden="true" />
      <span>{{ item.label }}</span>
      <span class="font-mono" :class="modelValue === item.value ? 'text-signal-400' : item.toneClass">
        {{ item.count }}
      </span>
      <span
        v-if="modelValue === item.value"
        class="absolute inset-x-0 bottom-0 h-0.5 bg-signal-500"
        aria-hidden="true"
      />
    </button>
  </div>
</template>
