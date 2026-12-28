<script setup lang="ts">
const { workspace, status, can } = useWorkspace();
</script>

<template>
  <div v-if="!workspace && (status === 'idle' || status === 'pending')" class="flex h-dvh items-center justify-center">
    <UProgress animation="carousel" class="max-w-xs" />
  </div>

  <div v-else-if="!workspace" class="mx-auto flex h-dvh max-w-lg items-center px-4">
    <WorkspaceEmptyState
      class="w-full"
      icon="i-lucide-compass"
      title="We couldn't find that workspace"
      description="It may have been removed, or you may need an invite from someone in it."
    >
      <UButton to="/w" label="Your workspaces" />
    </WorkspaceEmptyState>
  </div>

  <UDashboardGroup v-else>
    <UDashboardSidebar collapsible :default-size="16" :min-size="13" :max-size="22" resizable>
      <template #header="{ collapsed }">
        <NuxtLink to="/w" class="flex items-center gap-2 font-medium tracking-[-0.03em] text-highlighted" aria-label="SupaPoker home">
          <img src="/logo.svg" alt="" class="size-6 shrink-0">
          <span v-if="!collapsed">SupaPoker</span>
        </NuxtLink>
      </template>
      <template #default="{ collapsed }">
        <WorkspaceSidebar :collapsed="collapsed" />
      </template>
    </UDashboardSidebar>

    <slot />

    <WorkItemPanel v-if="can('member')" />
  </UDashboardGroup>
</template>
