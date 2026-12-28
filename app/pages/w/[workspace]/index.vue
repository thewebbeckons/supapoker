<script setup lang="ts">
definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
</script>

<template>
  <WorkspacePage id="dashboard" title="Dashboard">
    <WorkspaceEmptyState icon="i-lucide-gauge" title="Dashboard" description="Under construction." />
  </WorkspacePage>
</template>
