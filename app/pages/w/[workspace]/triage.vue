<script setup lang="ts">
definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
</script>

<template>
  <WorkspacePage id="triage" title="Triage">
    <WorkspaceEmptyState icon="i-lucide-inbox" title="Triage" description="Under construction." />
  </WorkspacePage>
</template>
