<script setup lang="ts">
import {
  DASHBOARD_FIELDS,
  type DashboardConfig,
  type DashboardField,
  type ProjectRef,
} from "#shared/types/planning";
import type { ProjectHealth, ProjectStatus } from "#shared/utils/planning";

export interface DashboardAvailableProject extends ProjectRef {
  status: ProjectStatus;
  health: ProjectHealth;
  archivedAt: string | null;
}

const FIELD_META: Record<DashboardField, { label: string; description: string }> = {
  status: { label: "Status", description: "Planned, active, paused, maintenance, or completed" },
  lead: { label: "Lead", description: "Project owner" },
  repo: { label: "Repository", description: "Linked GitHub owner/name" },
  techStack: { label: "Tech stack", description: "Technology tags" },
  infrastructure: { label: "Infrastructure", description: "Hosting and platform tags" },
  targetDate: { label: "Target date", description: "Target milestone date" },
  progress: { label: "Progress", description: "Done vs total non-declined work items" },
  pullRequests: { label: "Open pull requests", description: "Open and draft pull request count" },
  time: { label: "Time logged (7d)", description: "Hours logged in the last 7 days" },
  latestUpdate: { label: "Latest update", description: "Most recent status note, author, and staleness" },
};

const props = defineProps<{
  open: boolean;
  config: DashboardConfig;
  availableProjects: DashboardAvailableProject[];
  hasSavedConfig: boolean;
  isSaving: boolean;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  "save": [config: DashboardConfig];
  "reset": [];
}>();

const isOpen = computed({
  get: () => props.open,
  set: value => emit("update:open", value),
});

const draftProjectIds = ref<string[]>([]);
const draftFields = ref<DashboardField[]>([]);
const draftLayout = ref<DashboardConfig["layout"]>("grid");
const draggedId = ref<string | null>(null);
const dropTargetId = ref<string | null>(null);

function syncFromProps() {
  draftProjectIds.value = [...props.config.projectIds];
  draftFields.value = [...props.config.fields];
  draftLayout.value = props.config.layout;
  draggedId.value = null;
  dropTargetId.value = null;
}

watch(() => props.open, (opened) => {
  if (opened) syncFromProps();
});

const projectById = computed(() =>
  new Map(props.availableProjects.map(project => [project.id, project])),
);

const trackedProjects = computed(() =>
  draftProjectIds.value
    .map(id => projectById.value.get(id))
    .filter((item): item is DashboardAvailableProject => Boolean(item)),
);

const untrackedProjects = computed(() => {
  const tracked = new Set(draftProjectIds.value);
  return props.availableProjects.filter(project => !tracked.has(project.id) && !project.archivedAt);
});

function addProject(id: string) {
  if (!draftProjectIds.value.includes(id)) {
    draftProjectIds.value.push(id);
  }
}

function removeProject(id: string) {
  draftProjectIds.value = draftProjectIds.value.filter(existing => existing !== id);
}

function moveProject(index: number, direction: "up" | "down") {
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= draftProjectIds.value.length) return;
  const next = [...draftProjectIds.value];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved!);
  draftProjectIds.value = next;
}

function selectActiveOnly() {
  draftProjectIds.value = props.availableProjects
    .filter(project => !project.archivedAt && project.status === "active")
    .map(project => project.id);
}

function selectAllUnarchived() {
  draftProjectIds.value = props.availableProjects
    .filter(project => !project.archivedAt)
    .map(project => project.id);
}

function clearTracked() {
  draftProjectIds.value = [];
}

function onDragStart(id: string, event: DragEvent) {
  draggedId.value = id;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
  }
}

function onDragOver(targetId: string, event: DragEvent) {
  if (!draggedId.value || draggedId.value === targetId) return;
  event.preventDefault();
  dropTargetId.value = targetId;
}

function onDrop(targetId: string, event: DragEvent) {
  event.preventDefault();
  const sourceId = draggedId.value ?? event.dataTransfer?.getData("text/plain");
  draggedId.value = null;
  dropTargetId.value = null;
  if (!sourceId || sourceId === targetId) return;

  const fromIndex = draftProjectIds.value.indexOf(sourceId);
  const toIndex = draftProjectIds.value.indexOf(targetId);
  if (fromIndex === -1 || toIndex === -1) return;

  const next = [...draftProjectIds.value];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved!);
  draftProjectIds.value = next;
}

function onDragEnd() {
  draggedId.value = null;
  dropTargetId.value = null;
}

function isFieldSelected(field: DashboardField) {
  return draftFields.value.includes(field);
}

function toggleField(field: DashboardField, checked: boolean) {
  if (checked) {
    if (!draftFields.value.includes(field)) {
      draftFields.value = DASHBOARD_FIELDS.filter(
        item => item === field || draftFields.value.includes(item),
      );
    }
  } else {
    draftFields.value = draftFields.value.filter(item => item !== field);
  }
}

function save() {
  emit("save", {
    projectIds: [...draftProjectIds.value],
    fields: [...draftFields.value],
    layout: draftLayout.value,
  });
}
</script>

<template>
  <USlideover
    v-model:open="isOpen"
    title="Customize dashboard"
    description="Your dashboard view is personal to you and saved per workspace."
    :ui="{ content: 'max-w-lg' }"
  >
    <template #body>
      <div class="space-y-6">
        <!-- Layout -->
        <section aria-labelledby="customize-layout" class="space-y-2.5">
          <h3 id="customize-layout" class="text-sm font-medium text-highlighted">Layout</h3>
          <div role="radiogroup" aria-label="Dashboard layout" class="grid grid-cols-2 gap-2">
            <button
              type="button"
              role="radio"
              :aria-checked="draftLayout === 'grid'"
              class="flex cursor-pointer items-center justify-center gap-2 border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary"
              :class="draftLayout === 'grid'
                ? 'border-signal-500 bg-elevated text-highlighted'
                : 'border-default bg-default text-muted hover:text-highlighted'"
              @click="draftLayout = 'grid'"
            >
              <UIcon name="i-lucide-layout-grid" class="size-4" aria-hidden="true" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              role="radio"
              :aria-checked="draftLayout === 'list'"
              class="flex cursor-pointer items-center justify-center gap-2 border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary"
              :class="draftLayout === 'list'
                ? 'border-signal-500 bg-elevated text-highlighted'
                : 'border-default bg-default text-muted hover:text-highlighted'"
              @click="draftLayout = 'list'"
            >
              <UIcon name="i-lucide-list" class="size-4" aria-hidden="true" />
              <span>List</span>
            </button>
          </div>
        </section>

        <!-- Tracked projects & ordering -->
        <section aria-labelledby="customize-projects" class="space-y-3 border-t border-default pt-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 id="customize-projects" class="text-sm font-medium text-highlighted">
                Tracked projects
                <span class="ms-1 font-mono text-xs text-dimmed">{{ trackedProjects.length }}</span>
              </h3>
              <p class="text-xs text-muted">Drag or use the arrow buttons to set display order.</p>
            </div>
            <div class="flex items-center gap-1">
              <UButton size="xs" color="neutral" variant="ghost" label="Active" @click="selectActiveOnly" />
              <UButton size="xs" color="neutral" variant="ghost" label="All" @click="selectAllUnarchived" />
              <UButton size="xs" color="neutral" variant="ghost" label="Clear" @click="clearTracked" />
            </div>
          </div>

          <p v-if="!trackedProjects.length" class="border border-default bg-default px-3 py-4 text-xs text-dimmed">
            No projects selected. Pick from the list below to track them here.
          </p>

          <ol v-else class="divide-y divide-default border border-default bg-default">
            <li
              v-for="(project, index) in trackedProjects"
              :key="project.id"
              draggable="true"
              class="flex items-center gap-2 px-2.5 py-2 transition-colors"
              :class="dropTargetId === project.id ? 'bg-elevated ring-1 ring-inset ring-signal-500' : ''"
              @dragstart="onDragStart(project.id, $event)"
              @dragover="onDragOver(project.id, $event)"
              @drop="onDrop(project.id, $event)"
              @dragend="onDragEnd"
            >
              <UIcon name="i-lucide-grip-vertical" class="size-4 shrink-0 cursor-grab text-dimmed" aria-hidden="true" />
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm text-highlighted">{{ project.name }}</p>
              </div>
              <ProjectHealthBadge :health="project.health" size="xs" />
              <div class="flex shrink-0 items-center gap-0.5">
                <UButton
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-arrow-up"
                  :disabled="index === 0"
                  :aria-label="`Move ${project.name} up`"
                  @click="moveProject(index, 'up')"
                />
                <UButton
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-arrow-down"
                  :disabled="index === trackedProjects.length - 1"
                  :aria-label="`Move ${project.name} down`"
                  @click="moveProject(index, 'down')"
                />
                <UButton
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-x"
                  :aria-label="`Remove ${project.name} from dashboard`"
                  @click="removeProject(project.id)"
                />
              </div>
            </li>
          </ol>

          <div v-if="untrackedProjects.length" class="space-y-2 pt-1">
            <p class="text-xs font-medium text-muted">Available to add</p>
            <ul class="divide-y divide-default border border-default bg-default">
              <li
                v-for="project in untrackedProjects"
                :key="project.id"
                class="flex items-center justify-between gap-2 px-3 py-2"
              >
                <div class="flex min-w-0 items-center gap-2">
                  <span class="truncate text-sm text-toned">{{ project.name }}</span>
                  <ProjectStatusBadge :status="project.status" size="xs" />
                </div>
                <UButton
                  size="xs"
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-plus"
                  label="Track"
                  :aria-label="`Track ${project.name}`"
                  @click="addProject(project.id)"
                />
              </li>
            </ul>
          </div>
        </section>

        <!-- Visible fields -->
        <section aria-labelledby="customize-fields" class="space-y-3 border-t border-default pt-5">
          <div>
            <h3 id="customize-fields" class="text-sm font-medium text-highlighted">Visible fields</h3>
            <p class="text-xs text-muted">Choose which details appear on each project.</p>
          </div>

          <ul class="divide-y divide-default border border-default bg-default">
            <li v-for="field in DASHBOARD_FIELDS" :key="field" class="px-3 py-2.5">
              <UCheckbox
                :model-value="isFieldSelected(field)"
                :label="FIELD_META[field].label"
                :description="FIELD_META[field].description"
                @update:model-value="value => toggleField(field, Boolean(value))"
              />
            </li>
          </ul>
        </section>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-between gap-2">
        <UButton
          v-if="hasSavedConfig"
          type="button"
          size="sm"
          color="neutral"
          variant="ghost"
          label="Reset to default"
          :disabled="isSaving"
          @click="emit('reset')"
        />
        <span v-else />

        <div class="flex items-center gap-2">
          <UButton
            type="button"
            size="sm"
            color="neutral"
            variant="ghost"
            label="Cancel"
            :disabled="isSaving"
            @click="isOpen = false"
          />
          <UButton
            type="button"
            size="sm"
            color="primary"
            label="Save view"
            :loading="isSaving"
            @click="save"
          />
        </div>
      </div>
    </template>
  </USlideover>
</template>
