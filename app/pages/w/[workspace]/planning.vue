<script setup lang="ts">
definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
</script>

<template>
  <WorkspacePage id="planning" title="Planning poker">
    <WorkspaceEmptyState icon="i-lucide-spade" title="Planning poker" description="Under construction." />
  </WorkspacePage>
</template>
