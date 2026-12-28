<script setup lang="ts">
definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
</script>

<template>
  <WorkspacePage id="board" title="Sprint board">
    <WorkspaceEmptyState icon="i-lucide-square-kanban" title="Sprint board" description="Under construction." />
  </WorkspacePage>
</template>
