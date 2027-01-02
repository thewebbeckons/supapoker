<script setup lang="ts" generic="T extends string | null">
const { label, options } = defineProps<{ label: string; options: { value: T; label: string }[] }>();
const value = defineModel<T>({ required: true });

// Options can be null ("All projects"), which USelect doesn't accept as a value.
const items = computed(() => options.map((option, index) => ({ label: option.label, value: index })));
const selected = computed({
  get: () => {
    const index = options.findIndex(option => option.value === value.value);
    return index < 0 ? undefined : index;
  },
  set: (index) => {
    const option = index === undefined ? undefined : options[index];
    if (option) value.value = option.value;
  },
});
</script>

<template>
  <UFormField :label="label" class="min-w-0">
    <USelect v-model="selected" :items="items" class="w-full" />
  </UFormField>
</template>
