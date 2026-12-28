<script setup lang="ts">
definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
</script>

<template>
  <WorkspacePage id="project" title="Project">
    <WorkspaceEmptyState icon="i-lucide-box" title="Project" description="Under construction." />
  </WorkspacePage>
</template>
