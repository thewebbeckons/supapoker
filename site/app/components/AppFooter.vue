<script setup lang="ts">
const GITHUB_URL = "https://github.com/thewebbeckons/supapoker";
const DEPLOY_URL = "https://deploy.workers.cloudflare.com/?url=https://github.com/thewebbeckons/supapoker";
</script>

<template>
  <footer class="border-t border-default bg-default">
    <div class="mx-auto flex max-w-[75rem] flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span class="font-medium tracking-[-0.02em] text-highlighted">SupaPoker</span>
        <span class="text-muted">Open source planning platform for your Cloudflare account.</span>
      </div>

      <div class="flex items-center gap-4 text-sm">
        <a
          :href="GITHUB_URL"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 text-muted transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <UIcon name="i-lucide-github" class="size-4" aria-hidden="true" />
          <span>GitHub</span>
        </a>
        <a
          :href="DEPLOY_URL"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1 text-muted transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span>Deploy to Cloudflare</span>
          <UIcon name="i-lucide-arrow-up-right" class="size-3.5" aria-hidden="true" />
        </a>
      </div>
    </div>
  </footer>
</template>
