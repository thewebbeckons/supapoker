<script setup lang="ts" generic="T extends string | null">
defineProps<{ label: string; options: { value: T; label: string }[] }>();
const value = defineModel<T>({ required: true });
</script>

<template>
  <label class="grid min-w-0 gap-1 text-sm text-muted">
    {{ label }}
    <select v-model="value" class="h-9 w-full min-w-0 truncate border border-default bg-default px-2 text-highlighted focus-visible:outline-2 focus-visible:outline-primary">
      <option v-for="option in options" :key="option.value ?? ''" :value="option.value">{{ option.label }}</option>
    </select>
  </label>
</template>
