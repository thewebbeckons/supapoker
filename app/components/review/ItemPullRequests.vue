<script setup lang="ts">
import type { PullRequest } from "#shared/types/planning";
import { PULL_REQUEST_STATE_DISPLAY } from "#shared/utils/planning";
const props = defineProps<{ workItemId: string }>();
const { api, can } = useWorkspace();
const { revision } = useWorkItemPanel();
const { data, error, refresh, status } = useFetch<{ requests: PullRequest[]; branch: string }>(
  () => api("pull-requests"), { query: computed(() => ({ workItemId: props.workItemId })), watch: [revision], immediate: can("member") },
);
</script>

<template>
  <section v-if="can('member')" class="min-w-0 space-y-2 text-sm">
    <h3 class="font-medium">Pull requests</h3>
    <UButton v-if="error" type="button" color="neutral" variant="outline" @click="refresh()">Retry loading pull requests</UButton>
    <p v-else-if="status === 'pending'" role="status">Loading pull requests…</p>
    <template v-else-if="data">
      <a v-for="pr in data.requests" :key="pr.id" :href="pr.url" target="_blank" rel="noopener noreferrer"
        class="block border-b border-default py-2 break-all hover:underline">
        <UBadge variant="subtle" :color="PULL_REQUEST_STATE_DISPLAY[pr.state].color">{{ PULL_REQUEST_STATE_DISPLAY[pr.state].label }}</UBadge>
        <span class="ml-2 font-mono text-xs text-muted">{{ pr.repoFullName }}#{{ pr.number }}</span>
        <span class="mt-1 block">{{ pr.title }}</span>
      </a>
      <p v-if="!data.requests.length" class="text-muted">No linked pull requests yet.</p>
      <p>Suggested branch</p>
      <AppCopyField label="branch name" :value="data.branch" />
    </template>
  </section>
</template>
