<script setup lang="ts">
import type { DashboardConfig } from "#shared/types/planning";
import type { DashboardAvailableProject } from "~/components/dashboard/CustomizeSlideover.vue";
import type { DashboardCardItem } from "~/components/dashboard/ProjectCard.vue";
import type { DashboardHealthFilter } from "~/components/dashboard/SummaryRail.vue";
import { apiErrorMessage } from "~/utils/api-error";

definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });

interface DashboardResponse {
  config: DashboardConfig;
  hasSavedConfig: boolean;
  totalWorkspaceProjects: number;
  items: DashboardCardItem[];
  availableProjects: DashboardAvailableProject[];
}

const { slug, workspace, can, path, api } = useWorkspace();
const { data: members } = useWorkspaceMembers();
const toast = useToast();

useHead({ title: computed(() => `Dashboard · ${workspace.value?.name ?? "SupaPoker"}`) });

watchEffect(() => {
  if (workspace.value && !can("member")) {
    void navigateTo(path("request"), { replace: true });
  }
});

const {
  data: dashboard,
  status: loadStatus,
  error,
  refresh,
} = useAsyncData<DashboardResponse | null>(
  () => `workspace-dashboard-${slug.value}`,
  async () => {
    if (!can("member")) return null;
    return $fetch<DashboardResponse>(api("dashboard"));
  },
  {
    default: () => null,
    watch: [slug, () => can("member")],
  },
);

const healthFilter = ref<DashboardHealthFilter>("all");
const customizeOpen = ref(false);
const createOpen = ref(false);
const isSavingConfig = ref(false);

const draggedProjectId = ref<string | null>(null);
const dropTargetProjectId = ref<string | null>(null);

watch(slug, () => {
  healthFilter.value = "all";
});

const items = computed(() => dashboard.value?.items ?? []);

const counts = computed(() => {
  let offTrack = 0;
  let atRisk = 0;
  let onTrack = 0;
  let stale = 0;
  for (const item of items.value) {
    if (item.project.health === "off_track") offTrack += 1;
    else if (item.project.health === "at_risk") atRisk += 1;
    else onTrack += 1;
    if (item.staleness.isStale) stale += 1;
  }
  return { total: items.value.length, offTrack, atRisk, onTrack, stale };
});

const visibleItems = computed(() => {
  if (healthFilter.value === "all") return items.value;
  if (healthFilter.value === "stale") return items.value.filter(item => item.staleness.isStale);
  return items.value.filter(item => item.project.health === healthFilter.value);
});

const canReorderDirectly = computed(() => healthFilter.value === "all" && items.value.length > 1);

async function persistConfig(nextConfig: DashboardConfig, options: { closeSlideover?: boolean; quiet?: boolean } = {}) {
  if (isSavingConfig.value) return;
  isSavingConfig.value = true;
  try {
    await $fetch(api("dashboard"), {
      method: "PUT",
      body: nextConfig,
    });
    if (options.closeSlideover) customizeOpen.value = false;
    await refresh();
    if (!options.quiet) {
      toast.add({ title: "Dashboard updated", color: "success" });
    }
  } catch (cause) {
    toast.add({
      title: "Could not save dashboard",
      description: apiErrorMessage(cause, "Try again."),
      color: "error",
    });
  } finally {
    isSavingConfig.value = false;
  }
}

async function resetConfig() {
  if (isSavingConfig.value) return;
  isSavingConfig.value = true;
  try {
    await $fetch(api("dashboard"), { method: "DELETE" });
    customizeOpen.value = false;
    healthFilter.value = "all";
    await refresh();
    toast.add({ title: "Dashboard reset to default", color: "neutral" });
  } catch (cause) {
    toast.add({
      title: "Could not reset dashboard",
      description: apiErrorMessage(cause, "Try again."),
      color: "error",
    });
  } finally {
    isSavingConfig.value = false;
  }
}

function setLayout(layout: DashboardConfig["layout"]) {
  if (!dashboard.value || dashboard.value.config.layout === layout) return;
  const next: DashboardConfig = {
    ...dashboard.value.config,
    layout,
  };
  dashboard.value = { ...dashboard.value, config: next };
  void persistConfig(next, { quiet: true });
}

function reorderProjects(fromIndex: number, toIndex: number) {
  if (!dashboard.value) return;
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
  const ids = [...dashboard.value.config.projectIds];
  if (fromIndex >= ids.length || toIndex >= ids.length) return;

  const [movedId] = ids.splice(fromIndex, 1);
  ids.splice(toIndex, 0, movedId!);

  const reorderedItems = [...dashboard.value.items];
  const [movedItem] = reorderedItems.splice(fromIndex, 1);
  reorderedItems.splice(toIndex, 0, movedItem!);

  const nextConfig: DashboardConfig = {
    ...dashboard.value.config,
    projectIds: ids,
  };
  dashboard.value = {
    ...dashboard.value,
    config: nextConfig,
    items: reorderedItems,
  };
  void persistConfig(nextConfig, { quiet: true });
}

function moveItem(index: number, direction: "up" | "down") {
  reorderProjects(index, direction === "up" ? index - 1 : index + 1);
}

function onCardDragStart(projectId: string, event: DragEvent) {
  if (!canReorderDirectly.value) return;
  draggedProjectId.value = projectId;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", projectId);
  }
}

function onCardDragOver(targetProjectId: string, event: DragEvent) {
  if (!canReorderDirectly.value || !draggedProjectId.value || draggedProjectId.value === targetProjectId) return;
  event.preventDefault();
  dropTargetProjectId.value = targetProjectId;
}

function onCardDrop(targetProjectId: string, event: DragEvent) {
  event.preventDefault();
  const sourceId = draggedProjectId.value ?? event.dataTransfer?.getData("text/plain");
  draggedProjectId.value = null;
  dropTargetProjectId.value = null;
  if (!canReorderDirectly.value || !sourceId || sourceId === targetProjectId || !dashboard.value) return;

  const fromIndex = dashboard.value.config.projectIds.indexOf(sourceId);
  const toIndex = dashboard.value.config.projectIds.indexOf(targetProjectId);
  reorderProjects(fromIndex, toIndex);
}

function onCardDragEnd() {
  draggedProjectId.value = null;
  dropTargetProjectId.value = null;
}

function onProjectCreated() {
  void refresh();
}
</script>

<template>
  <WorkspacePage id="dashboard" title="Dashboard">
    <template #actions>
      <div class="flex flex-wrap items-center gap-2">
        <div
          v-if="dashboard && dashboard.totalWorkspaceProjects > 0"
          role="group"
          aria-label="Dashboard layout"
          class="inline-flex border border-default bg-muted"
        >
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-layout-grid"
            aria-label="Grid layout"
            :aria-pressed="dashboard.config.layout === 'grid'"
            :class="dashboard.config.layout === 'grid' ? 'bg-elevated text-signal-400' : 'text-muted'"
            @click="setLayout('grid')"
          />
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-list"
            aria-label="List layout"
            :aria-pressed="dashboard.config.layout === 'list'"
            :class="dashboard.config.layout === 'list' ? 'bg-elevated text-signal-400' : 'text-muted'"
            @click="setLayout('list')"
          />
        </div>

        <UButton
          v-if="dashboard && dashboard.totalWorkspaceProjects > 0"
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-lucide-sliders-horizontal"
          aria-label="Customize dashboard"
          @click="customizeOpen = true"
        >
          <span class="hidden sm:inline">Customize</span>
        </UButton>

        <UButton
          v-if="!dashboard || dashboard.totalWorkspaceProjects > 0"
          size="sm"
          color="primary"
          icon="i-lucide-plus"
          label="New project"
          @click="createOpen = true"
        />
      </div>
    </template>

    <!-- Loading -->
    <div v-if="loadStatus === 'pending' && !dashboard" class="space-y-4">
      <USkeleton class="h-10 w-80 max-w-full" />
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div v-for="n in 3" :key="n" class="space-y-4 border border-default bg-muted p-4">
          <USkeleton class="h-5 w-40" />
          <USkeleton class="h-4 w-56 max-w-full" />
          <USkeleton class="h-2 w-full" />
          <USkeleton class="h-10 w-full" />
        </div>
      </div>
    </div>

    <!-- Error -->
    <div v-else-if="error" role="alert" class="space-y-3 border border-default bg-muted p-6">
      <p class="text-sm text-highlighted">We couldn't load your dashboard.</p>
      <p class="text-xs text-muted">{{ apiErrorMessage(error, "Try again in a moment.") }}</p>
      <UButton size="sm" color="neutral" variant="outline" label="Try again" @click="() => refresh()" />
    </div>

    <!-- Empty workspace: no projects exist yet -->
    <div v-else-if="dashboard && dashboard.totalWorkspaceProjects === 0" class="space-y-6">
      <WorkspaceEmptyState
        icon="i-lucide-gauge"
        title="Start tracking your workspace"
        description="Add your first project or internal asset to monitor health, progress, and updates here, or submit a request to kick off the workflow."
      >
        <UButton
          color="primary"
          icon="i-lucide-plus"
          label="Add a project"
          @click="createOpen = true"
        />
        <UButton
          :to="path('request')"
          color="neutral"
          variant="outline"
          icon="i-lucide-square-pen"
          label="Submit a request"
        />
      </WorkspaceEmptyState>

      <div class="grid grid-cols-1 gap-px border border-default bg-(--ui-border) sm:grid-cols-2">
        <button
          type="button"
          class="flex cursor-pointer items-start gap-3 bg-muted p-4 text-left transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary"
          @click="createOpen = true"
        >
          <UIcon name="i-lucide-box" class="mt-0.5 size-4 shrink-0 text-signal-400" aria-hidden="true" />
          <div class="min-w-0 space-y-1">
            <p class="text-sm font-medium text-highlighted">Add a project or asset</p>
            <p class="text-xs text-muted">
              Record ownership, repository, stack, and status updates so everyone sees what needs attention.
            </p>
          </div>
        </button>

        <NuxtLink
          :to="path('request')"
          class="flex items-start gap-3 bg-muted p-4 transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary"
        >
          <UIcon name="i-lucide-square-pen" class="mt-0.5 size-4 shrink-0 text-signal-400" aria-hidden="true" />
          <div class="min-w-0 space-y-1">
            <p class="text-sm font-medium text-highlighted">Submit a request</p>
            <p class="text-xs text-muted">
              File a feature, bug, or chore into triage to estimate and schedule in a sprint.
            </p>
          </div>
        </NuxtLink>
      </div>
    </div>

    <!-- Workspace has projects, but this person's dashboard tracks none -->
    <WorkspaceEmptyState
      v-else-if="dashboard && !items.length"
      icon="i-lucide-sliders-horizontal"
      title="No projects tracked on your dashboard"
      description="Choose which projects and assets you want to follow, or reset to track active projects."
    >
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-sliders-horizontal"
        label="Customize dashboard"
        @click="customizeOpen = true"
      />
      <UButton
        v-if="dashboard.hasSavedConfig"
        color="neutral"
        variant="outline"
        label="Reset to default"
        :loading="isSavingConfig"
        @click="resetConfig"
      />
    </WorkspaceEmptyState>

    <!-- Active dashboard -->
    <div v-else-if="dashboard" class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <DashboardSummaryRail
          v-model="healthFilter"
          :total="counts.total"
          :off-track="counts.offTrack"
          :at-risk="counts.atRisk"
          :on-track="counts.onTrack"
          :stale="counts.stale"
        />

        <NuxtLink
          :to="path('projects')"
          class="inline-flex items-center gap-1 text-xs text-muted hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
        >
          <span>All projects</span>
          <span class="font-mono text-dimmed">({{ dashboard.totalWorkspaceProjects }})</span>
          <UIcon name="i-lucide-arrow-right" class="size-3.5" aria-hidden="true" />
        </NuxtLink>
      </div>

      <!-- Focused filter empty -->
      <div
        v-if="!visibleItems.length"
        class="dotted flex flex-wrap items-center justify-between gap-3 border border-default px-4 py-8"
      >
        <p class="text-sm text-muted">No tracked projects match this filter.</p>
        <UButton
          size="xs"
          color="neutral"
          variant="outline"
          label="Show all tracked"
          @click="healthFilter = 'all'"
        />
      </div>

      <!-- Grid layout -->
      <div
        v-else-if="dashboard.config.layout === 'grid'"
        class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        <DashboardProjectCard
          v-for="(item, index) in visibleItems"
          :key="item.project.id"
          :item="item"
          :fields="dashboard.config.fields"
          :allow-reorder="canReorderDirectly"
          :can-move-up="index > 0"
          :can-move-down="index < visibleItems.length - 1"
          :is-drop-target="dropTargetProjectId === item.project.id"
          @move="direction => moveItem(index, direction)"
          @dragstart="onCardDragStart(item.project.id, $event)"
          @dragover="onCardDragOver(item.project.id, $event)"
          @drop="onCardDrop(item.project.id, $event)"
          @dragend="onCardDragEnd"
        />
      </div>

      <!-- List layout -->
      <ul v-else class="divide-y divide-default border border-default bg-muted">
        <DashboardProjectRow
          v-for="(item, index) in visibleItems"
          :key="item.project.id"
          :item="item"
          :fields="dashboard.config.fields"
          :allow-reorder="canReorderDirectly"
          :can-move-up="index > 0"
          :can-move-down="index < visibleItems.length - 1"
          :is-drop-target="dropTargetProjectId === item.project.id"
          @move="direction => moveItem(index, direction)"
          @dragstart="onCardDragStart(item.project.id, $event)"
          @dragover="onCardDragOver(item.project.id, $event)"
          @drop="onCardDrop(item.project.id, $event)"
          @dragend="onCardDragEnd"
        />
      </ul>
    </div>

    <DashboardCustomizeSlideover
      v-if="dashboard"
      v-model:open="customizeOpen"
      :config="dashboard.config"
      :available-projects="dashboard.availableProjects"
      :has-saved-config="dashboard.hasSavedConfig"
      :is-saving="isSavingConfig"
      @save="config => persistConfig(config, { closeSlideover: true })"
      @reset="resetConfig"
    />

    <ProjectFormSlideover
      v-model:open="createOpen"
      :project="null"
      :members="members"
      @saved="onProjectCreated"
    />
  </WorkspacePage>
</template>
