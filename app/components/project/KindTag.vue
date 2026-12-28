<script setup lang="ts">
import type { ProjectKind } from "#shared/utils/planning";

const { kind } = defineProps<{ kind: ProjectKind }>();

const label = computed(() => (kind === "asset" ? "Asset" : "Project"));
const icon = computed(() => (kind === "asset" ? "i-lucide-server" : "i-lucide-box"));
</script>

<template>
  <span class="inline-flex items-center gap-1 border border-default bg-elevated px-1.5 py-0.5 text-xs text-muted">
    <UIcon :name="icon" class="size-3 shrink-0 text-dimmed" aria-hidden="true" />
    <span>{{ label }}</span>
  </span>
</template>
