<script setup lang="ts">
definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
</script>

<template>
  <WorkspacePage id="time" title="Time">
    <WorkspaceEmptyState icon="i-lucide-timer" title="Time" description="Under construction." />
  </WorkspacePage>
</template>
