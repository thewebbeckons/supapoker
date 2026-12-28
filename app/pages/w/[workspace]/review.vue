<script setup lang="ts">
import type { PullRequest } from "#shared/types/planning";
import { CHECKS_STATE_DISPLAY, REVIEW_STATE_DISPLAY, PULL_REQUEST_STATE_DISPLAY } from "#shared/utils/planning";
import { formatTimeAgo } from "@vueuse/core";

definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
const { api, path, slug, can } = useWorkspace();
const { revision, open } = useWorkItemPanel();
const { data, status, error, refresh } = useFetch<{ configured: boolean; requests: PullRequest[] }>(
  () => api("pull-requests"), { watch: [revision] },
);
const project = ref("all");
watch(slug, () => { project.value = "all"; });
const options = computed(() => {
  const projects = new Map<string, string>();
  for (const pr of data.value?.requests ?? []) if (pr.project) projects.set(pr.project.id, pr.project.name);
  return [{ label: "All projects", value: "all" }, ...Array.from(projects, ([value, label]) => ({ value, label }))];
});
const groups = computed(() => {
  const titles = ["Ready to merge", "Needs review", "Changes requested or checks failing", "Drafts", "Merged in the last 14 days"];
  const sections = titles.map(title => ({ title, rows: [] as PullRequest[] }));
  for (const pr of data.value?.requests ?? []) {
    if (project.value !== "all" && project.value !== pr.project?.id) continue;
    const index = pr.state === "merged" ? 4 : pr.state === "draft" ? 3
      : pr.checksState === "failure" || pr.reviewState === "changes_requested" ? 2
      : pr.reviewState === "approved" ? 0 : 1;
    sections[index]!.rows.push(pr);
  }
  return sections.filter(section => section.rows.length);
});
</script>

<template>
  <WorkspacePage id="review" title="Code review">
    <template #actions>
      <UButton color="neutral" variant="ghost" icon="i-lucide-refresh-cw" aria-label="Refresh pull requests"
        :loading="status === 'pending'" @click="refresh()" />
    </template>
    <template v-if="data?.configured" #toolbar>
      <USelect v-model="project" :items="options" aria-label="Filter by project" class="w-56 max-w-full" />
    </template>
    <WorkspaceEmptyState v-if="error" icon="i-lucide-alert-circle" title="Could not load pull requests">
      <UButton color="neutral" variant="outline" @click="refresh()">Try again</UButton>
    </WorkspaceEmptyState>
    <p v-else-if="!data" role="status">Loading pull requests…</p>
    <WorkspaceEmptyState v-else-if="!data.configured" icon="i-lucide-github" title="Connect GitHub"
      description="A workspace admin can add a webhook to a GitHub repository or organization to bring pull requests here.">
      <UButton v-if="can('admin')" :to="path('settings')" color="neutral" variant="outline">Workspace settings</UButton>
    </WorkspaceEmptyState>
    <WorkspaceEmptyState v-else-if="!groups.length" icon="i-lucide-git-pull-request" title="No pull requests"
      description="Open and recently merged pull requests appear here when GitHub sends an update." />
    <section v-for="group in groups" v-else :key="group.title" class="min-w-0">
      <h2 class="flex items-center gap-2 border-b border-default pb-2 text-sm font-medium">
        {{ group.title }} <span class="font-mono text-xs text-muted">{{ group.rows.length }}</span>
      </h2>
      <article v-for="pr in group.rows" :key="pr.id" class="flex flex-wrap items-center justify-between gap-3 border-b border-default py-4 text-sm">
        <div class="min-w-0 flex-1 basis-72 space-y-2">
          <a :href="pr.url" target="_blank" rel="noopener noreferrer" class="font-medium wrap-anywhere text-highlighted hover:underline">
            <UIcon :name="PULL_REQUEST_STATE_DISPLAY[pr.state].icon" class="align-middle text-muted" />
            {{ pr.title }} <UIcon name="i-lucide-arrow-up-right" class="align-middle text-muted" />
          </a>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs wrap-anywhere text-muted">
            <span class="font-mono">{{ pr.repoFullName }}#{{ pr.number }}</span>
            <span>{{ pr.authorLogin }}</span><code>{{ pr.headBranch }}</code>
            <time :datetime="pr.openedAt" :title="new Date(pr.openedAt).toLocaleString()">Opened {{ formatTimeAgo(new Date(pr.openedAt)) }}</time>
          </div>
          <div v-if="pr.workItems.length" class="flex flex-wrap gap-2">
            <UButton v-for="item in pr.workItems" :key="item.id" size="xs" variant="outline" color="neutral"
              class="font-mono" :title="item.title" @click="open(Number(item.ref.split('-')[1]))">{{ item.ref }}</UButton>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-mono text-xs"><span class="text-success">+{{ pr.additions }}</span> <span class="text-error">−{{ pr.deletions }}</span></span>
          <UBadge v-for="badge in [REVIEW_STATE_DISPLAY[pr.reviewState], CHECKS_STATE_DISPLAY[pr.checksState]]"
            :key="badge.label" :icon="badge.icon" :color="badge.color" variant="subtle">{{ badge.label }}</UBadge>
        </div>
      </article>
    </section>
  </WorkspacePage>
</template>
