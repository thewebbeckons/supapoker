<script setup lang="ts">
const { openNumber, close } = useWorkItemPanel();
const { workspace, slug } = useWorkspace();
</script>

<template>
  <USlideover :open="!!openNumber" :title="workspace?.itemPrefix + '-' + openNumber" description="Work item details and activity"
    :ui="{ content: 'sm:max-w-xl sm:shadow-none', title: 'font-mono', description: 'sr-only' }" @update:open="!$event && close()">
    <template #body>
      <WorkItemEditor v-if="openNumber" :key="slug + ':' + openNumber" :number="openNumber" />
    </template>
  </USlideover>
</template>
