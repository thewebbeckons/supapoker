<script setup lang="ts">
const { landing = false } = defineProps<{ landing?: boolean }>();
const isFeedbackOpen = ref(false);
</script>

<template>
  <UFooter
    :ui="{
      root: 'border-t border-default bg-default',
      container: landing ? 'max-w-[75rem] px-4 py-6 sm:px-6 lg:px-8 lg:py-5' : 'py-6 lg:py-5',
    }"
  >
    <template #left>
      <div class="flex items-center gap-5 text-sm">
        <span class="font-medium tracking-[-0.02em] text-highlighted">SupaPoker</span>
        <NuxtLink
          to="/privacy"
          class="text-muted transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Privacy
        </NuxtLink>
      </div>
    </template>

    <template #right>
      <div class="flex items-center gap-1" aria-label="SupaPoker links">
        <UTooltip text="Buy me a coffee">
          <UButton
            to="https://buymeacoffee.com/667z7beckons"
            external
            target="_blank"
            rel="noopener noreferrer"
            icon="i-lucide-coffee"
            color="neutral"
            variant="ghost"
            size="sm"
            aria-label="Buy me a coffee (opens in a new tab)"
          />
        </UTooltip>

        <UTooltip text="View on GitHub">
          <UButton
            to="https://github.com/thewebbeckons/supapoker"
            external
            target="_blank"
            rel="noopener noreferrer"
            icon="i-lucide-github"
            color="neutral"
            variant="ghost"
            size="sm"
            aria-label="View SupaPoker on GitHub (opens in a new tab)"
          />
        </UTooltip>

        <UTooltip text="Send feedback">
          <UButton
            icon="i-lucide-bug"
            color="neutral"
            variant="ghost"
            size="sm"
            aria-label="Send feedback"
            @click="isFeedbackOpen = true"
          />
        </UTooltip>
      </div>
    </template>
  </UFooter>

  <AppFeedbackModal v-model="isFeedbackOpen" />
</template>
