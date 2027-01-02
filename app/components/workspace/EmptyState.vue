<script setup lang="ts">
defineProps<{ icon: string; title: string; description?: string }>();
</script>

<template>
  <div class="dotted flex flex-col items-center gap-3 border border-default px-6 py-16 text-center">
    <UIcon :name="icon" class="size-6 text-dimmed" aria-hidden="true" />
    <h2 class="text-lg font-medium text-highlighted">{{ title }}</h2>
    <p v-if="description" class="max-w-md text-sm text-muted text-pretty">{{ description }}</p>
    <div v-if="$slots.default" class="mt-2 flex flex-wrap justify-center gap-2">
      <slot />
    </div>
  </div>
</template>
