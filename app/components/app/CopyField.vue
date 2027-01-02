<script setup lang="ts">
import { useClipboard } from "@vueuse/core";
defineProps<{ label: string; value: string }>();
const { copied, copy } = useClipboard({ legacy: true });
const toast = useToast();
async function copyValue(value: string) {
  try {
    await copy(value);
  } catch {
    toast.add({ title: "Select the text and copy it manually.", color: "error" });
  }
}
</script>

<template>
  <div class="flex items-center gap-2 border border-default bg-elevated px-2 py-1">
    <code class="min-w-0 flex-1 select-all text-xs break-all">{{ value }}</code>
    <UButton type="button" color="neutral" variant="ghost" size="xs" :aria-label="'Copy ' + label"
      :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'" @click="copyValue(value)">
      {{ copied ? "Copied" : "Copy" }}
    </UButton>
  </div>
</template>
