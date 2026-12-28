<script setup lang="ts">
definePageMeta({ middleware: ["registered-auth"] });
useHead({ title: "Workspaces · SupaPoker" });

const { data: workspaces } = useWorkspaces();
</script>

<template>
  <div class="mx-auto max-w-xl space-y-8 px-4 py-16">
    <h1 class="display text-4xl text-highlighted">Your workspaces</h1>
    <ul class="divide-y divide-default border border-default">
      <li v-for="workspace in workspaces" :key="workspace.id">
        <NuxtLink :to="`/w/${workspace.slug}`" class="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-elevated">
          <span class="font-mono text-xs text-signal-400">{{ workspace.itemPrefix }}</span>
          <span class="font-medium text-highlighted">{{ workspace.name }}</span>
          <span class="ms-auto text-sm text-muted">{{ workspace.organization.name }}</span>
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
