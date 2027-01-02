<template>
  <div class="flex min-h-dvh flex-col items-center justify-center gap-6 bg-default px-4 py-12 text-default">
    <div class="flex items-center gap-2.5 text-base font-medium tracking-[-0.02em] text-highlighted">
      <img src="/logo.svg" alt="" class="size-6">
      <span>SupaPoker</span>
    </div>
    <main class="w-full max-w-md border border-default bg-muted p-6 sm:p-8">
      <slot />
    </main>
  </div>
</template>
