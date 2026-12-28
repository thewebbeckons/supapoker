<script setup lang="ts">
const { label = "Password" } = defineProps<{ label?: string }>();
const password = defineModel<string>({ required: true });
const { passwordStrength } = usePasswordStrength(password);
</script>

<template>
  <UFormField :label="label" name="password" required>
    <UInput v-model="password" type="password" name="password" autocomplete="new-password" size="lg" class="w-full" />
    <ul class="mt-3 grid grid-cols-2 gap-1.5 text-xs">
      <li
        v-for="rule in passwordStrength"
        :key="rule.label"
        class="flex items-center gap-1.5"
        :class="rule.met ? 'text-success' : 'text-muted'"
      >
        <UIcon :name="rule.met ? 'i-lucide-check' : 'i-lucide-circle'" class="size-3 shrink-0" aria-hidden="true" />
        {{ rule.label }}<span v-if="rule.met" class="sr-only"> (done)</span>
      </li>
    </ul>
  </UFormField>
</template>
