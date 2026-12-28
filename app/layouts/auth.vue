<template>
  <div class="flex min-h-dvh flex-col bg-default text-default">
    <header class="border-b border-default bg-default">
      <div class="mx-auto flex h-(--ui-header-height) max-w-[75rem] items-center justify-between px-4 sm:px-6 lg:px-8">
        <NuxtLink
          to="/"
          class="flex items-center gap-2.5 text-base font-medium tracking-[-0.02em] text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <img src="/logo.svg" alt="" class="size-6" aria-hidden="true">
          <span>SupaPoker</span>
        </NuxtLink>
        <UButton
          icon="i-lucide-arrow-left"
          to="/"
          variant="ghost"
          color="neutral"
          size="sm"
          label="Back"
        />
      </div>
    </header>

    <main class="flex flex-1 items-center justify-center px-4 py-12 sm:py-16">
      <div class="w-full max-w-md border border-default bg-muted p-6 sm:p-8">
        <slot />
      </div>
    </main>
  </div>
</template>
