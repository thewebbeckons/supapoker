<script setup lang="ts">
const GITHUB_URL = "https://github.com/thewebbeckons/supapoker";
const DEPLOY_URL = "https://deploy.workers.cloudflare.com/?url=https://github.com/thewebbeckons/supapoker";
</script>

<template>
  <header class="sticky top-0 z-50 border-b border-default bg-default/90 backdrop-blur">
    <div class="mx-auto flex h-(--ui-header-height) max-w-[75rem] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
      <a
        href="#top"
        class="flex items-center gap-2.5 text-base font-medium tracking-[-0.02em] text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <img src="/logo.svg" alt="" class="size-6" aria-hidden="true">
        <span>SupaPoker</span>
      </a>

      <nav aria-label="Primary" class="hidden items-center gap-6 text-sm text-muted md:flex">
        <a href="#workflow" class="transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          Workflow
        </a>
        <a href="#planning-and-code" class="transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          Planning &amp; code
        </a>
        <a href="#time-and-projects" class="transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          Time &amp; projects
        </a>
        <a href="#self-host" class="transition-colors hover:text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          Self-host
        </a>
      </nav>

      <div class="flex items-center gap-2">
        <UButton
          :to="GITHUB_URL"
          external
          target="_blank"
          rel="noopener noreferrer"
          icon="i-lucide-github"
          color="neutral"
          variant="ghost"
          size="sm"
          label="GitHub"
          class="hidden sm:inline-flex"
        />
        <UButton
          :to="GITHUB_URL"
          external
          target="_blank"
          rel="noopener noreferrer"
          icon="i-lucide-github"
          color="neutral"
          variant="ghost"
          size="sm"
          aria-label="View SupaPoker on GitHub"
          class="sm:hidden"
        />
        <UButton
          :to="DEPLOY_URL"
          external
          target="_blank"
          rel="noopener noreferrer"
          color="neutral"
          variant="outline"
          size="sm"
          trailing-icon="i-lucide-arrow-up-right"
          label="Deploy"
        />
      </div>
    </div>
  </header>
</template>
