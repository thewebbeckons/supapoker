<script setup lang="ts">
const { user, isAdmin, signOut } = useCurrentUser();
const { data: profile } = useProfile();

const name = computed(() => profile.value?.name || user.value?.name || "Account");
const avatar = computed(() => ({ src: profile.value?.avatar || undefined, alt: name.value }));

const links = computed(() => [
  { label: "Workspaces", to: "/", icon: "i-lucide-layout-grid" },
  ...(isAdmin.value ? [{ label: "People", to: "/people", icon: "i-lucide-users" }] : []),
]);

const menu = computed(() => [
  // The header hides its links on small screens.
  links.value.map(link => ({ ...link, class: "sm:hidden" })),
  [
    { label: "Account settings", icon: "i-lucide-settings", to: "/account" },
    { label: "Log out", icon: "i-lucide-log-out", onSelect: signOut },
  ],
]);
</script>

<template>
  <header class="border-b border-default bg-default">
    <div class="mx-auto flex h-(--ui-header-height) max-w-3xl items-center gap-4 px-4 sm:px-6">
      <NuxtLink
        to="/"
        aria-label="SupaPoker home"
        class="flex items-center gap-2.5 font-medium tracking-[-0.02em] text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <img src="/logo.svg" alt="" class="size-6">
        <span>SupaPoker</span>
      </NuxtLink>

      <nav aria-label="Main" class="hidden items-center gap-1 sm:flex">
        <UButton
          v-for="link in links"
          :key="link.to"
          :label="link.label"
          :to="link.to"
          color="neutral"
          variant="ghost"
          size="sm"
          exact
          active-class="text-highlighted"
          inactive-class="text-muted"
        />
      </nav>

      <UDropdownMenu :items="menu" :content="{ align: 'end' }" :ui="{ content: 'w-56' }">
        <UButton color="neutral" variant="ghost" class="ms-auto min-w-0 gap-2 px-2" aria-label="Account menu">
          <UAvatar v-bind="avatar" size="xs" />
          <span class="max-w-32 truncate text-sm text-toned">{{ name }}</span>
          <UIcon name="i-lucide-chevron-down" class="size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
        </UButton>
      </UDropdownMenu>
    </div>
  </header>
</template>
