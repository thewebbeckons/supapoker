<script setup lang="ts">
definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
</script>

<template>
  <WorkspacePage id="review" title="Code review">
    <WorkspaceEmptyState icon="i-lucide-git-pull-request" title="Code review" description="Under construction." />
  </WorkspacePage>
</template>
