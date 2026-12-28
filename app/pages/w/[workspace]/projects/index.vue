<script setup lang="ts">
definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
</script>

<template>
  <WorkspacePage id="projects" title="Projects">
    <WorkspaceEmptyState icon="i-lucide-box" title="Projects" description="Under construction." />
  </WorkspacePage>
</template>
