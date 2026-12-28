<script setup lang="ts">
definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
</script>

<template>
  <WorkspacePage id="request" title="New request">
    <WorkspaceEmptyState icon="i-lucide-square-pen" title="New request" description="Under construction." />
  </WorkspacePage>
</template>
