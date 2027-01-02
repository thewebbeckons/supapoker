<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";
import type { Project, ProjectUpdate } from "#shared/types/planning";
import {
  PROJECT_KINDS,
  PROJECT_STATUS_DISPLAY,
  PROJECT_STATUSES,
  type ProjectKind,
  type ProjectStatus,
} from "#shared/utils/planning";
import { apiErrorMessage } from "~/utils/api-error";

definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });

interface ProjectListItem extends Project {
  latestUpdate: ProjectUpdate | null;
  staleness: {
    isStale: boolean;
    ageDays: number | null;
    ageLabel: string | null;
    staleLabel: string | null;
  };
}

const ALL = "__all__";
const UNASSIGNED = "__unassigned__";

const { slug, workspace, can, path, api } = useWorkspace();
const { data: members } = useWorkspaceMembers();
const { refresh: refreshProjectOptions } = useProjectOptions();
const toast = useToast();

useHead({ title: computed(() => `Projects · ${workspace.value?.name ?? "SupaPoker"}`) });

watchEffect(() => {
  if (workspace.value && !can("member")) {
    void navigateTo(path("request"), { replace: true });
  }
});

const archivedFilter = ref<"active" | "archived" | "all">("active");
const searchQuery = ref("");
const kindFilter = ref<string>(ALL);
const statusFilter = ref<string>(ALL);
const leadFilter = ref<string>(ALL);

const {
  data: projects,
  status: loadStatus,
  error,
  refresh,
} = useAsyncData<ProjectListItem[]>(
  () => `workspace-projects-${slug.value}-${archivedFilter.value}`,
  async () => {
    if (!can("member")) return [];
    return $fetch<ProjectListItem[]>(api("projects"), {
      query: { archived: archivedFilter.value },
    });
  },
  {
    default: () => [],
    watch: [slug, archivedFilter, () => can("member")],
  },
);

const slideoverOpen = ref(false);
const editingProject = ref<Project | null>(null);
const busyProjectId = ref<string | null>(null);

const kindItems = [
  { value: ALL, label: "All kinds" },
  ...PROJECT_KINDS.map(value => ({
    value,
    label: value === "asset" ? "Assets" : "Projects",
  })),
];

const statusItems = [
  { value: ALL, label: "All statuses" },
  ...PROJECT_STATUSES.map(value => ({
    value,
    label: PROJECT_STATUS_DISPLAY[value].label,
  })),
];

const leadItems = computed(() => [
  { value: ALL, label: "All leads" },
  { value: UNASSIGNED, label: "Unassigned" },
  ...members.value.map(member => ({
    value: member.id,
    label: member.name,
  })),
]);

const archivedItems = [
  { value: "active", label: "Active" },
  { value: "archived", label: "Archived" },
  { value: "all", label: "All" },
];

const hasActiveFilters = computed(() =>
  Boolean(searchQuery.value.trim())
  || kindFilter.value !== ALL
  || statusFilter.value !== ALL
  || leadFilter.value !== ALL,
);

const filteredProjects = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  return projects.value.filter((item) => {
    if (kindFilter.value !== ALL && item.kind !== (kindFilter.value as ProjectKind)) return false;
    if (statusFilter.value !== ALL && item.status !== (statusFilter.value as ProjectStatus)) return false;
    if (leadFilter.value === UNASSIGNED && item.lead !== null) return false;
    if (leadFilter.value !== ALL && leadFilter.value !== UNASSIGNED && item.lead?.id !== leadFilter.value) {
      return false;
    }
    if (query) {
      const haystack = [
        item.name,
        item.description ?? "",
        item.repoFullName ?? "",
        item.lead?.name ?? "",
        ...item.techStack,
        ...item.infrastructure,
      ].join(" ").toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
});

function clearFilters() {
  searchQuery.value = "";
  kindFilter.value = ALL;
  statusFilter.value = ALL;
  leadFilter.value = ALL;
}

function openCreate() {
  editingProject.value = null;
  slideoverOpen.value = true;
}

function openEdit(project: Project) {
  editingProject.value = project;
  slideoverOpen.value = true;
}

async function toggleArchive(project: ProjectListItem) {
  if (busyProjectId.value) return;
  busyProjectId.value = project.id;
  const restoring = Boolean(project.archivedAt);
  try {
    await $fetch(api(`projects/${project.id}/${restoring ? "restore" : "archive"}`), {
      method: "POST",
    });
    toast.add({
      title: restoring ? "Project restored" : "Project archived",
      description: project.name,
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
    busyProjectId.value = null;
  }
}

function rowMenuItems(project: ProjectListItem): DropdownMenuItem[][] {
  return [
    [
      {
        label: "Open project",
        icon: "i-lucide-arrow-up-right",
        to: path(`projects/${project.id}`),
      },
      {
        label: "Edit details",
        icon: "i-lucide-pencil",
        onSelect: () => openEdit(project),
      },
    ],
    [
      {
        label: project.archivedAt ? "Restore" : "Archive",
        icon: project.archivedAt ? "i-lucide-archive-restore" : "i-lucide-archive",
        onSelect: () => { void toggleArchive(project); },
      },
    ],
  ];
}

function healthAccentClass(health: Project["health"]) {
  if (health === "off_track") return "border-s-2 border-s-error";
  if (health === "at_risk") return "border-s-2 border-s-warning";
  return "border-s-2 border-s-transparent";
}

function onSaved() {
  void refresh();
}
</script>

<template>
  <WorkspacePage id="projects" title="Projects">
    <template #actions>
      <UButton
        color="primary"
        size="sm"
        icon="i-lucide-plus"
        label="New project"
        @click="openCreate"
      />
    </template>

    <template #toolbar>
      <div class="flex w-full flex-wrap items-center gap-2 py-1">
        <UInput
          v-model="searchQuery"
          size="sm"
          icon="i-lucide-search"
          placeholder="Search projects, repos, stack..."
          aria-label="Search projects"
          class="min-w-0 flex-1 basis-48 sm:max-w-xs"
        />

        <USelect
          v-model="kindFilter"
          size="sm"
          :items="kindItems"
          aria-label="Filter by kind"
          class="w-32"
        />

        <USelect
          v-model="statusFilter"
          size="sm"
          :items="statusItems"
          aria-label="Filter by status"
          class="w-36"
        />

        <USelect
          v-model="leadFilter"
          size="sm"
          :items="leadItems"
          aria-label="Filter by lead"
          class="w-36"
        />

        <USelect
          v-model="archivedFilter"
          size="sm"
          :items="archivedItems"
          aria-label="Archive filter"
          class="w-28"
        />

        <UButton
          v-if="hasActiveFilters"
          size="sm"
          color="neutral"
          variant="ghost"
          icon="i-lucide-x"
          label="Clear"
          @click="clearFilters"
        />

        <span
          v-if="loadStatus === 'success' && projects.length"
          class="ms-auto font-mono text-xs text-dimmed"
        >
          {{ filteredProjects.length }}/{{ projects.length }}
        </span>
      </div>
    </template>

    <div class="space-y-4">
      <!-- Loading -->
      <div v-if="loadStatus === 'pending' && !projects.length" class="divide-y divide-default border border-default bg-muted">
        <div v-for="n in 4" :key="n" class="flex items-center justify-between gap-4 px-4 py-4">
          <div class="min-w-0 flex-1 space-y-2">
            <USkeleton class="h-4 w-48" />
            <USkeleton class="h-3 w-72 max-w-full" />
          </div>
          <USkeleton class="hidden h-5 w-24 sm:block" />
        </div>
      </div>

      <!-- Error -->
      <div v-else-if="error" role="alert" class="space-y-3 border border-default bg-muted p-6">
        <p class="text-sm text-highlighted">We couldn't load projects.</p>
        <p class="text-xs text-muted">{{ apiErrorMessage(error, "Try again in a moment.") }}</p>
        <UButton size="sm" color="neutral" variant="outline" label="Try again" @click="() => refresh()" />
      </div>

      <!-- Empty workspace / archive view -->
      <WorkspaceEmptyState
        v-else-if="!projects.length"
        icon="i-lucide-box"
        :title="archivedFilter === 'archived' ? 'No archived projects' : 'No projects yet'"
        :description="archivedFilter === 'archived'
          ? 'Archived projects and assets appear here when you move them out of active tracking.'
          : 'Add projects and internal assets to track their status, health, lead, stack, and updates.'"
      >
        <UButton
          v-if="archivedFilter !== 'archived'"
          color="neutral"
          variant="outline"
          icon="i-lucide-plus"
          label="New project"
          @click="openCreate"
        />
        <UButton
          v-else
          color="neutral"
          variant="outline"
          label="View active projects"
          @click="archivedFilter = 'active'"
        />
      </WorkspaceEmptyState>

      <!-- Filtered empty -->
      <WorkspaceEmptyState
        v-else-if="!filteredProjects.length"
        icon="i-lucide-filter-x"
        title="No matching projects"
        description="Nothing matches the current search and filter criteria."
      >
        <UButton color="neutral" variant="outline" label="Clear filters" @click="clearFilters" />
      </WorkspaceEmptyState>

      <!-- Scannable hairline list -->
      <ul v-else class="divide-y divide-default border border-default bg-muted">
        <li
          v-for="project in filteredProjects"
          :key="project.id"
          class="transition-colors hover:bg-elevated/60"
          :class="healthAccentClass(project.health)"
        >
          <div class="flex items-start justify-between gap-3 px-4 py-3.5">
            <div class="min-w-0 flex-1 space-y-2">
              <!-- Row 1: Name, kind, badges -->
              <div class="flex flex-wrap items-center gap-2">
                <NuxtLink
                  :to="path(`projects/${project.id}`)"
                  class="min-w-0 truncate text-sm font-medium text-highlighted hover:text-signal-400 focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {{ project.name }}
                </NuxtLink>

                <ProjectKindTag :kind="project.kind" />

                <UBadge
                  v-if="project.archivedAt"
                  color="neutral"
                  variant="outline"
                  size="xs"
                  label="Archived"
                />

                <ProjectStatusBadge :status="project.status" size="xs" />
                <ProjectHealthBadge :health="project.health" size="xs" />
              </div>

              <!-- Row 2: Lead, repo, stack -->
              <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
                <span class="inline-flex items-center gap-1.5">
                  <UAvatar
                    v-if="project.lead"
                    :src="project.lead.avatar ?? undefined"
                    :alt="project.lead.name"
                    size="3xs"
                  />
                  <UIcon v-else name="i-lucide-user" class="size-3.5 text-dimmed" aria-hidden="true" />
                  <span :class="project.lead ? 'text-toned' : 'text-dimmed'">
                    {{ project.lead?.name ?? "Unassigned" }}
                  </span>
                </span>

                <span v-if="project.repoFullName" class="inline-flex items-center gap-1 font-mono text-muted">
                  <UIcon name="i-lucide-folder-git-2" class="size-3.5 shrink-0 text-dimmed" aria-hidden="true" />
                  <span class="truncate">{{ project.repoFullName }}</span>
                </span>

                <div v-if="project.techStack.length" class="flex flex-wrap items-center gap-1">
                  <span
                    v-for="tag in project.techStack.slice(0, 4)"
                    :key="tag"
                    class="border border-default bg-default px-1.5 py-0.5 text-[11px] text-toned"
                  >
                    {{ tag }}
                  </span>
                  <span
                    v-if="project.techStack.length > 4"
                    class="font-mono text-[11px] text-dimmed"
                  >
                    +{{ project.techStack.length - 4 }}
                  </span>
                </div>
              </div>

              <!-- Row 3: Latest update or staleness -->
              <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs">
                <template v-if="project.latestUpdate">
                  <span class="min-w-0 flex-1 truncate text-muted">
                    {{ project.latestUpdate.body }}
                  </span>
                  <span class="shrink-0 text-dimmed">
                    {{ project.latestUpdate.author?.name ?? "Unknown" }}
                    ·
                    <span class="font-mono">{{ project.staleness.ageLabel }}</span>
                  </span>
                  <span
                    v-if="project.staleness.isStale && project.staleness.staleLabel"
                    class="inline-flex shrink-0 items-center gap-1 text-warning"
                  >
                    <UIcon name="i-lucide-clock-alert" class="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{{ project.staleness.staleLabel }}</span>
                  </span>
                </template>
                <span
                  v-else-if="project.staleness.staleLabel"
                  class="inline-flex items-center gap-1 text-dimmed"
                >
                  <UIcon name="i-lucide-clock" class="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{{ project.staleness.staleLabel }}</span>
                </span>
              </div>
            </div>

            <UDropdownMenu :items="rowMenuItems(project)" :content="{ align: 'end' }">
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                icon="i-lucide-ellipsis"
                :loading="busyProjectId === project.id"
                :aria-label="`Actions for ${project.name}`"
              />
            </UDropdownMenu>
          </div>
        </li>
      </ul>
    </div>

    <ProjectFormSlideover
      v-model:open="slideoverOpen"
      :project="editingProject"
      :members="members"
      @saved="onSaved"
    />
  </WorkspacePage>
</template>
