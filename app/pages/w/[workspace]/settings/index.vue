<script setup lang="ts">
definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
</script>

<template>
  <WorkspacePage id="settings" title="Workspace settings">
    <WorkspaceEmptyState icon="i-lucide-settings" title="Workspace settings" description="Under construction." />
  </WorkspacePage>
</template>
