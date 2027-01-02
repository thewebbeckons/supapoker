<script setup lang="ts">
import type { Project, ProjectUpdate, PullRequest, WorkItem } from "#shared/types/planning";
import {
  CHECKS_STATE_DISPLAY,
  formatDuration,
  PULL_REQUEST_STATE_DISPLAY,
  REVIEW_STATE_DISPLAY,
  type WorkItemStatus,
} from "#shared/utils/planning";
import { apiErrorMessage } from "~/utils/api-error";

definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });

interface ProjectDetail extends Project {
  updates: ProjectUpdate[];
  openWorkItems: WorkItem[];
  openPullRequests: PullRequest[];
  progress: {
    done: number;
    total: number;
    percent: number;
  };
  staleness: {
    isStale: boolean;
    ageDays: number | null;
    ageLabel: string | null;
    staleLabel: string | null;
  };
  timeTotalSeconds: number;
  timeLast7DaysSeconds: number;
}

const OPEN_STATUS_ORDER: WorkItemStatus[] = [
  "in_progress",
  "in_review",
  "todo",
  "backlog",
  "triage",
];

const route = useRoute();
const { slug, workspace, can, path, api } = useWorkspace();
const { data: members } = useWorkspaceMembers();
const { refresh: refreshProjectOptions } = useProjectOptions();
const { user: currentUser } = useCurrentUser();
const workItemPanel = useWorkItemPanel();
const toast = useToast();

const projectId = computed(() => String(route.params.projectId ?? ""));

watchEffect(() => {
  if (workspace.value && !can("member")) {
    void navigateTo(path("request"), { replace: true });
  }
});

const {
  data: project,
  status: loadStatus,
  error,
  refresh,
} = useAsyncData<ProjectDetail | null>(
  () => `workspace-project-${slug.value}-${projectId.value}`,
  async () => {
    if (!can("member") || !projectId.value) return null;
    return $fetch<ProjectDetail>(api(`projects/${projectId.value}`));
  },
  {
    default: () => null,
    watch: [slug, projectId, () => can("member")],
  },
);

useHead({
  title: computed(() =>
    project.value
      ? `${project.value.name} · ${workspace.value?.name ?? "SupaPoker"}`
      : `Project · ${workspace.value?.name ?? "SupaPoker"}`,
  ),
});

// Refresh open work items and progress whenever the shared item panel saves.
watch(workItemPanel.revision, () => {
  if (can("member") && projectId.value) {
    void refresh();
  }
});

const editOpen = ref(false);
const isTogglingArchive = ref(false);

const groupedWorkItems = computed(() => {
  const items = project.value?.openWorkItems ?? [];
  const byStatus = new Map<WorkItemStatus, WorkItem[]>();
  for (const item of items) {
    const list = byStatus.get(item.status) ?? [];
    list.push(item);
    byStatus.set(item.status, list);
  }
  return OPEN_STATUS_ORDER
    .filter(status => (byStatus.get(status)?.length ?? 0) > 0)
    .map(status => ({
      status,
      items: byStatus.get(status)!,
    }));
});

function isSafeHttpHref(url: string | null | undefined): url is string {
  return Boolean(url && (url.startsWith("https://") || url.startsWith("http://")));
}

function itemNumberFromRef(ref: string): number | null {
  const last = Number(ref.split("-").pop());
  return Number.isInteger(last) && last > 0 ? last : null;
}

function formatIsoDate(iso: string) {
  return iso.slice(0, 10);
}

async function toggleArchive() {
  if (!project.value || isTogglingArchive.value) return;
  isTogglingArchive.value = true;
  const restoring = Boolean(project.value.archivedAt);
  try {
    await $fetch(api(`projects/${project.value.id}/${restoring ? "restore" : "archive"}`), {
      method: "POST",
    });
    toast.add({
      title: restoring ? "Project restored" : "Project archived",
      description: project.value.name,
      color: "neutral",
    });
    await Promise.all([refresh(), refreshProjectOptions()]);
  } catch (cause) {
    toast.add({
      title: restoring ? "Could not restore project" : "Could not archive project",
      description: apiErrorMessage(cause, "Try again."),
      color: "error",
    });
  } finally {
    isTogglingArchive.value = false;
  }
}

function onUpdated() {
  void refresh();
}
</script>

<template>
  <WorkspacePage id="project" :title="project?.name ?? 'Project'">
    <template #actions>
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          :to="path('projects')"
          size="sm"
          color="neutral"
          variant="ghost"
          icon="i-lucide-arrow-left"
          label="Projects"
        />

        <template v-if="project">
          <TimeTimerButton :project-id="project.id" />

          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-pencil"
            label="Edit"
            @click="editOpen = true"
          />

          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            :icon="project.archivedAt ? 'i-lucide-archive-restore' : 'i-lucide-archive'"
            :label="project.archivedAt ? 'Restore' : 'Archive'"
            :loading="isTogglingArchive"
            @click="toggleArchive"
          />
        </template>
      </div>
    </template>

    <!-- Loading -->
    <div v-if="loadStatus === 'pending' && !project" class="space-y-6">
      <div class="space-y-3 border-b border-default pb-6">
        <USkeleton class="h-8 w-64" />
        <USkeleton class="h-4 w-96 max-w-full" />
      </div>
      <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <USkeleton class="h-48 w-full" />
        <USkeleton class="h-48 w-full" />
      </div>
    </div>

    <!-- Error / Not found -->
    <WorkspaceEmptyState
      v-else-if="error || !project"
      icon="i-lucide-box"
      title="We couldn't find that project"
      :description="error ? apiErrorMessage(error, 'It may have been removed or belongs to another workspace.') : 'It may have been removed.'"
    >
      <UButton :to="path('projects')" color="neutral" variant="outline" label="Back to projects" />
      <UButton v-if="error" color="neutral" variant="ghost" label="Try again" @click="() => refresh()" />
    </WorkspaceEmptyState>

    <!-- Project content -->
    <div v-else class="space-y-6">
      <!-- Archived notice -->
      <div
        v-if="project.archivedAt"
        role="status"
        class="flex flex-wrap items-center justify-between gap-3 border border-warning/50 bg-muted px-4 py-3 text-sm"
      >
        <div class="flex items-center gap-2 text-warning">
          <UIcon name="i-lucide-archive" class="size-4 shrink-0" aria-hidden="true" />
          <span>This {{ project.kind }} is archived.</span>
        </div>
        <UButton
          size="xs"
          color="neutral"
          variant="outline"
          label="Restore"
          :loading="isTogglingArchive"
          @click="toggleArchive"
        />
      </div>

      <!-- Header -->
      <header class="space-y-4 border-b border-default pb-6">
        <div class="flex flex-wrap items-center gap-2.5">
          <h1 class="display text-3xl text-highlighted">{{ project.name }}</h1>
          <ProjectKindTag :kind="project.kind" />
          <ProjectStatusBadge :status="project.status" />
          <ProjectHealthBadge :health="project.health" />
        </div>

        <p
          v-if="project.description"
          class="max-w-3xl whitespace-pre-wrap break-words text-sm leading-relaxed text-toned"
        >
          {{ project.description }}
        </p>

        <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
          <span class="inline-flex items-center gap-1.5">
            <span class="text-dimmed">Lead</span>
            <UAvatar
              v-if="project.lead"
              :src="project.lead.avatar ?? undefined"
              :alt="project.lead.name"
              size="3xs"
            />
            <span :class="project.lead ? 'text-highlighted' : 'text-dimmed'">
              {{ project.lead?.name ?? "Unassigned" }}
            </span>
          </span>

          <a
            v-if="project.repoFullName"
            :href="`https://github.com/${project.repoFullName}`"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1 font-mono text-toned hover:text-signal-400 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <UIcon name="i-lucide-folder-git-2" class="size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
            <span>{{ project.repoFullName }}</span>
            <UIcon name="i-lucide-arrow-up-right" class="size-3 shrink-0 text-dimmed" aria-hidden="true" />
          </a>

          <a
            v-if="isSafeHttpHref(project.productionUrl)"
            :href="project.productionUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1 text-toned hover:text-signal-400 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <UIcon name="i-lucide-globe" class="size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
            <span>Production</span>
            <UIcon name="i-lucide-arrow-up-right" class="size-3 shrink-0 text-dimmed" aria-hidden="true" />
          </a>

          <span v-if="project.targetDate" class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-calendar" class="size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
            <span class="text-dimmed">Target</span>
            <span class="font-mono text-toned">{{ project.targetDate }}</span>
          </span>

          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-timer" class="size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
            <span class="font-mono text-toned">{{ formatDuration(project.timeTotalSeconds) }}</span>
            <span class="text-dimmed">logged</span>
          </span>
        </div>
      </header>

      <!-- Main + metadata sidebar -->
      <div class="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <!-- Main column -->
        <div class="min-w-0 space-y-8">
          <!-- Updates timeline + composer -->
          <section aria-labelledby="section-updates" class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <h2 id="section-updates" class="text-base font-medium text-highlighted">
                  Status updates
                </h2>
                <span class="font-mono text-xs text-dimmed">{{ project.updates.length }}</span>
              </div>
              <span
                v-if="project.staleness.isStale && project.staleness.staleLabel"
                class="inline-flex items-center gap-1 text-xs text-warning"
              >
                <UIcon name="i-lucide-clock-alert" class="size-3.5 shrink-0" aria-hidden="true" />
                <span>{{ project.staleness.staleLabel }}</span>
              </span>
            </div>

            <ProjectUpdateComposer
              :project-id="project.id"
              :current-health="project.health"
              @posted="onUpdated"
            />

            <ProjectUpdateTimeline
              :project-id="project.id"
              :updates="project.updates"
              :current-user-id="currentUser?.id ?? null"
              @deleted="onUpdated"
            />
          </section>

          <!-- Open work items grouped by status -->
          <section aria-labelledby="section-work-items" class="space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <h2 id="section-work-items" class="text-base font-medium text-highlighted">
                  Open work items
                </h2>
                <span class="font-mono text-xs text-dimmed">{{ project.openWorkItems.length }}</span>
              </div>
              <span v-if="project.progress.total > 0" class="font-mono text-xs text-muted">
                {{ project.progress.done }}/{{ project.progress.total }} done ({{ project.progress.percent }}%)
              </span>
            </div>

            <div
              v-if="!groupedWorkItems.length"
              class="dotted border border-default px-4 py-6 text-center"
            >
              <p class="text-sm text-muted">No open work items linked to this {{ project.kind }}.</p>
            </div>

            <div v-else class="space-y-4">
              <div
                v-for="group in groupedWorkItems"
                :key="group.status"
                class="border border-default bg-muted"
              >
                <div class="flex items-center justify-between gap-2 border-b border-default bg-elevated/60 px-3 py-2">
                  <WorkStatusBadge :status="group.status" />
                  <span class="font-mono text-xs text-dimmed">{{ group.items.length }}</span>
                </div>

                <ul class="divide-y divide-default">
                  <li v-for="item in group.items" :key="item.id">
                    <button
                      type="button"
                      class="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary"
                      @click="workItemPanel.open(item.number)"
                    >
                      <WorkTypeIcon :type="item.type" />
                      <WorkPriorityIcon :priority="item.priority" />
                      <span class="shrink-0 font-mono text-xs text-signal-400">{{ item.ref }}</span>
                      <span class="min-w-0 flex-1 truncate text-sm text-default">{{ item.title }}</span>
                      <span
                        v-if="item.estimate !== null"
                        class="shrink-0 border border-default px-1.5 py-0.5 font-mono text-[11px] text-muted"
                      >
                        {{ item.estimate }}
                      </span>
                      <UAvatar
                        v-if="item.assignee"
                        :src="item.assignee.avatar ?? undefined"
                        :alt="item.assignee.name"
                        size="3xs"
                        class="shrink-0"
                      />
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          </section>

          <!-- Open pull requests -->
          <section aria-labelledby="section-pull-requests" class="space-y-3">
            <div class="flex items-center gap-2">
              <h2 id="section-pull-requests" class="text-base font-medium text-highlighted">
                Open pull requests
              </h2>
              <span class="font-mono text-xs text-dimmed">{{ project.openPullRequests.length }}</span>
            </div>

            <div
              v-if="!project.openPullRequests.length"
              class="dotted border border-default px-4 py-6 text-center"
            >
              <p class="text-sm text-muted">No open pull requests linked to this {{ project.kind }}.</p>
            </div>

            <ul v-else class="divide-y divide-default border border-default bg-muted">
              <li
                v-for="pr in project.openPullRequests"
                :key="pr.id"
                class="space-y-2 px-4 py-3"
              >
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div class="min-w-0 flex-1 space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <UBadge
                        :color="PULL_REQUEST_STATE_DISPLAY[pr.state].color"
                        :icon="PULL_REQUEST_STATE_DISPLAY[pr.state].icon"
                        :label="PULL_REQUEST_STATE_DISPLAY[pr.state].label"
                        size="xs"
                      />
                      <a
                        v-if="isSafeHttpHref(pr.url)"
                        :href="pr.url"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="min-w-0 truncate text-sm font-medium text-highlighted hover:text-signal-400 focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        <span class="font-mono text-muted">#{{ pr.number }}</span>
                        {{ pr.title }}
                      </a>
                      <span v-else class="min-w-0 truncate text-sm font-medium text-highlighted">
                        <span class="font-mono text-muted">#{{ pr.number }}</span>
                        {{ pr.title }}
                      </span>
                    </div>

                    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      <span class="font-mono">{{ pr.headBranch }}</span>
                      <span>by {{ pr.authorLogin }}</span>
                      <span class="font-mono">
                        <span class="text-success">+{{ pr.additions }}</span>
                        /
                        <span class="text-error">-{{ pr.deletions }}</span>
                      </span>
                    </div>
                  </div>

                  <div class="flex flex-wrap items-center gap-1.5">
                    <UBadge
                      :color="REVIEW_STATE_DISPLAY[pr.reviewState].color"
                      :icon="REVIEW_STATE_DISPLAY[pr.reviewState].icon"
                      :label="REVIEW_STATE_DISPLAY[pr.reviewState].label"
                      size="xs"
                    />
                    <UBadge
                      v-if="pr.checksState !== 'none'"
                      :color="CHECKS_STATE_DISPLAY[pr.checksState].color"
                      :icon="CHECKS_STATE_DISPLAY[pr.checksState].icon"
                      :label="CHECKS_STATE_DISPLAY[pr.checksState].label"
                      size="xs"
                    />
                  </div>
                </div>

                <div v-if="pr.workItems.length" class="flex flex-wrap items-center gap-1.5">
                  <button
                    v-for="linked in pr.workItems"
                    :key="linked.id"
                    type="button"
                    class="inline-flex cursor-pointer items-center gap-1 border border-default bg-default px-1.5 py-0.5 font-mono text-[11px] text-signal-400 transition-colors hover:border-signal-500 focus-visible:outline-2 focus-visible:outline-primary"
                    @click="() => { const n = itemNumberFromRef(linked.ref); if (n) workItemPanel.open(n); }"
                  >
                    {{ linked.ref }}
                  </button>
                </div>
              </li>
            </ul>
          </section>
        </div>

        <!-- Metadata overview sidebar -->
        <aside aria-label="Project metadata" class="min-w-0 space-y-6 border-t border-default pt-6 lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0">
          <!-- Progress -->
          <div class="space-y-2 border-b border-default pb-5">
            <ProjectProgressBar
              :done="project.progress.done"
              :total="project.progress.total"
              :percent="project.progress.percent"
            />
          </div>

          <!-- Time logged -->
          <dl class="space-y-2.5 border-b border-default pb-5 text-xs">
            <div class="flex items-center justify-between gap-2">
              <dt class="text-muted">Total time logged</dt>
              <dd class="font-mono text-sm text-highlighted">{{ formatDuration(project.timeTotalSeconds) }}</dd>
            </div>
            <div class="flex items-center justify-between gap-2">
              <dt class="text-muted">Last 7 days</dt>
              <dd class="font-mono text-toned">{{ formatDuration(project.timeLast7DaysSeconds) }}</dd>
            </div>
          </dl>

          <!-- Tech stack -->
          <div class="space-y-2 border-b border-default pb-5">
            <h3 class="text-xs font-medium text-muted">Tech stack</h3>
            <div v-if="project.techStack.length" class="flex flex-wrap gap-1.5">
              <span
                v-for="tag in project.techStack"
                :key="tag"
                class="border border-default bg-muted px-2 py-0.5 text-xs text-toned"
              >
                {{ tag }}
              </span>
            </div>
            <p v-else class="text-xs text-dimmed">None listed</p>
          </div>

          <!-- Infrastructure -->
          <div class="space-y-2 border-b border-default pb-5">
            <h3 class="text-xs font-medium text-muted">Infrastructure</h3>
            <div v-if="project.infrastructure.length" class="flex flex-wrap gap-1.5">
              <span
                v-for="tag in project.infrastructure"
                :key="tag"
                class="inline-flex items-center gap-1 border border-default bg-muted px-2 py-0.5 text-xs text-toned"
              >
                <UIcon name="i-lucide-server" class="size-3 shrink-0 text-dimmed" aria-hidden="true" />
                <span>{{ tag }}</span>
              </span>
            </div>
            <p v-else class="text-xs text-dimmed">None listed</p>
          </div>

          <!-- Links -->
          <div class="space-y-2 border-b border-default pb-5">
            <h3 class="text-xs font-medium text-muted">Links</h3>
            <ul v-if="project.links.length" class="space-y-1.5">
              <li v-for="(link, index) in project.links" :key="`${link.url}-${index}`">
                <a
                  v-if="isSafeHttpHref(link.url)"
                  :href="link.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="flex items-center justify-between gap-2 border border-default bg-muted px-2.5 py-1.5 text-xs text-toned transition-colors hover:border-accented hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span class="truncate">{{ link.label }}</span>
                  <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
                </a>
              </li>
            </ul>
            <p v-else class="text-xs text-dimmed">No links added</p>
          </div>

          <!-- Details -->
          <dl class="space-y-2 text-xs">
            <div class="flex items-center justify-between gap-2">
              <dt class="text-muted">Kind</dt>
              <dd class="text-toned">{{ project.kind === "asset" ? "Asset" : "Project" }}</dd>
            </div>
            <div v-if="project.targetDate" class="flex items-center justify-between gap-2">
              <dt class="text-muted">Target date</dt>
              <dd class="font-mono text-toned">{{ project.targetDate }}</dd>
            </div>
            <div class="flex items-center justify-between gap-2">
              <dt class="text-muted">Created</dt>
              <dd class="font-mono text-dimmed">{{ formatIsoDate(project.createdAt) }}</dd>
            </div>
            <div class="flex items-center justify-between gap-2">
              <dt class="text-muted">Updated</dt>
              <dd class="font-mono text-dimmed">{{ formatIsoDate(project.updatedAt) }}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>

    <ProjectFormSlideover
      v-model:open="editOpen"
      :project="project"
      :members="members"
      @saved="onUpdated"
    />
  </WorkspacePage>
</template>
