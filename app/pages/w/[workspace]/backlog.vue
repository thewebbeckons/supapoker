<script setup lang="ts">
definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
</script>

<template>
  <WorkspacePage id="backlog" title="Backlog">
    <WorkspaceEmptyState icon="i-lucide-layers" title="Backlog" description="Under construction." />
  </WorkspacePage>
</template>
