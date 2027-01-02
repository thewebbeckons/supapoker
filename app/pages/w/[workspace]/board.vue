<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";
import type { Sprint, WorkItem } from "#shared/types/planning";
import { BOARD_STATUSES, type BoardStatus } from "#shared/utils/planning";
import type { SprintSummary } from "~~/server/api/workspaces/[workspace]/sprints/summaries.get";
import {
  applyOptimisticMove,
  computeMoveSortOrder,
  computeSprintProgress,
  createBoardMoveCoordinator,
  groupBoardColumns,
  resolveFullColumnTargetIndex,
} from "~/components/board/-logic";
import { apiErrorMessage } from "~/utils/api-error";

definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });

const { slug, workspace, can, path, api } = useWorkspace();
const { user } = useCurrentUser();
const { data: members } = useWorkspaceMembers();
const { data: projects } = useProjectOptions();
const { refresh: refreshPipeline } = usePipeline();
const panel = useWorkItemPanel();
const toast = useToast();

useHead(() => ({
  title: workspace.value ? `Sprint board · ${workspace.value.name}` : "Sprint board · SupaPoker",
}));

const sprints = ref<Sprint[]>([]);
const summaries = ref<Record<string, SprintSummary>>({});
const boardItems = ref<WorkItem[]>([]);
const isInitialLoading = ref(true);
const loadError = ref<string | null>(null);

const assigneeFilter = ref("all");
const projectFilter = ref("all");

const startingSprintId = ref<string | null>(null);
const savingItemIds = ref<Set<string>>(new Set());

// Modals & drawer state
const showSprintForm = ref(false);
const editingSprint = ref<Sprint | null>(null);
const showCompleteModal = ref(false);
const completingSprint = ref<Sprint | null>(null);
const showDeleteModal = ref(false);
const deletingSprint = ref<Sprint | null>(null);
const showCompletedSummaryModal = ref(false);
const viewingCompletedSprint = ref<Sprint | null>(null);
const showQuickAddModal = ref(false);
const showSprintsDrawer = ref(false);

// Drag state
const draggingItemId = ref<string | null>(null);
const dropTarget = ref<{ status: BoardStatus; index: number } | null>(null);

const activeSprint = computed(() => sprints.value.find(s => s.status === "active") ?? null);
const plannedSprints = computed(() => sprints.value.filter(s => s.status === "planned"));
const completedSprints = computed(() => sprints.value.filter(s => s.status === "completed"));

const sprintProgress = computed(() => computeSprintProgress(boardItems.value));

const filteredItems = computed(() =>
  boardItems.value.filter((item) => {
    if (assigneeFilter.value === "unassigned") {
      if (item.assignee !== null) return false;
    } else if (assigneeFilter.value !== "all") {
      if (item.assignee?.id !== assigneeFilter.value) return false;
    }

    if (projectFilter.value === "none") {
      if (item.project !== null) return false;
    } else if (projectFilter.value !== "all") {
      if (item.project?.id !== projectFilter.value) return false;
    }

    return true;
  }),
);

const fullColumns = computed(() => groupBoardColumns(boardItems.value));
const visibleColumns = computed(() => groupBoardColumns(filteredItems.value));

function setItemSaving(itemId: string, saving: boolean) {
  const next = new Set(savingItemIds.value);
  if (saving) next.add(itemId);
  else next.delete(itemId);
  savingItemIds.value = next;
}

const moveCoordinator = createBoardMoveCoordinator<WorkItem>({
  getItem: id => boardItems.value.find(item => item.id === id),
  applyOptimistic: (id, target) => {
    boardItems.value = applyOptimisticMove(boardItems.value, id, target);
    setItemSaving(id, true);
  },
  applyConfirmed: (confirmed) => {
    boardItems.value = boardItems.value.map(item => (item.id === confirmed.id ? confirmed : item));
    setItemSaving(confirmed.id, false);
  },
  rollback: (id, snapshot) => {
    boardItems.value = boardItems.value.map(item => (item.id === id ? snapshot : item));
    setItemSaving(id, false);
  },
  persist: (id, target) =>
    $fetch<WorkItem>(api(`items/${id}`), {
      method: "PATCH",
      body: {
        status: target.status,
        sortOrder: target.sortOrder,
      },
    }),
  onSettled: () => {
    void Promise.all([refreshPipeline(), refreshSummariesOnly()]);
  },
  onError: (_id, error) => {
    toast.add({
      title: "Move not saved",
      description: apiErrorMessage(error, "The card was returned to its previous position."),
      color: "error",
    });
  },
});

let lastFetchedAt = 0;
let activeLoadToken = 0;

async function refreshSummariesOnly() {
  if (!can("member") || !slug.value) return;
  try {
    summaries.value = await $fetch<Record<string, SprintSummary>>(api("sprints/summaries"));
  } catch {
    // Non-critical summary refresh; primary board state remains intact.
  }
}

async function fetchBoardData(options: { silent?: boolean; includePipeline?: boolean } = {}) {
  if (!can("member") || !slug.value) {
    isInitialLoading.value = false;
    return;
  }

  const token = ++activeLoadToken;
  if (!options.silent) {
    isInitialLoading.value = true;
  }
  loadError.value = null;

  try {
    const [fetchedSprints, fetchedSummaries] = await Promise.all([
      $fetch<Sprint[]>(api("sprints")),
      $fetch<Record<string, SprintSummary>>(api("sprints/summaries")),
    ]);
    if (token !== activeLoadToken) return;

    sprints.value = fetchedSprints;
    summaries.value = fetchedSummaries;

    const currentActive = fetchedSprints.find(s => s.status === "active") ?? null;
    if (currentActive) {
      const fetchedItems = await $fetch<WorkItem[]>(
        api(`items?sprintId=${encodeURIComponent(currentActive.id)}`),
      );
      if (token !== activeLoadToken) return;
      boardItems.value = moveCoordinator.mergeServerItems(fetchedItems);
    } else {
      boardItems.value = [];
    }

    lastFetchedAt = Date.now();
    if (options.includePipeline) {
      await refreshPipeline();
    }
  } catch (error) {
    if (token !== activeLoadToken) return;
    if (!options.silent || !sprints.value.length) {
      loadError.value = apiErrorMessage(error, "We couldn't load the sprint board.");
    }
  } finally {
    if (token === activeLoadToken) {
      isInitialLoading.value = false;
    }
  }
}

watch(
  () => [slug.value, can("member")] as const,
  ([nextSlug, isMember]) => {
    assigneeFilter.value = "all";
    projectFilter.value = "all";
    if (nextSlug && isMember) {
      void fetchBoardData();
    } else if (!isMember) {
      isInitialLoading.value = false;
    }
  },
  { immediate: true },
);

// Refresh when the shared item detail panel saves changes.
watch(panel.revision, () => {
  void fetchBoardData({ silent: true, includePipeline: true });
});

// Refetch board when the window regains focus.
function handleWindowFocus() {
  if (document.visibilityState === "hidden") return;
  if (Date.now() - lastFetchedAt < 1000) return;
  void fetchBoardData({ silent: true });
}

onMounted(() => {
  window.addEventListener("focus", handleWindowFocus);
  document.addEventListener("visibilitychange", handleWindowFocus);
});

onBeforeUnmount(() => {
  window.removeEventListener("focus", handleWindowFocus);
  document.removeEventListener("visibilitychange", handleWindowFocus);
});

// Card movement (drag & drop + keyboard/touch menu)
function handleDragStart(item: WorkItem, event: DragEvent) {
  draggingItemId.value = item.id;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", item.id);
  }
}

function handleDragOverColumn(status: BoardStatus, targetIndex: number, event: DragEvent) {
  if (!draggingItemId.value) return;
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = "move";
  }
  dropTarget.value = { status, index: targetIndex };
}

function handleDropOnColumn(status: BoardStatus, event: DragEvent) {
  const itemId = draggingItemId.value || event.dataTransfer?.getData("text/plain") || null;
  const targetIndex = dropTarget.value?.status === status
    ? dropTarget.value.index
    : visibleColumns.value[status].length;

  draggingItemId.value = null;
  dropTarget.value = null;

  if (!itemId) return;
  const item = boardItems.value.find(i => i.id === itemId);
  if (!item) return;

  const fullCol = fullColumns.value[status];
  const visibleCol = visibleColumns.value[status];
  const fullIndex = resolveFullColumnTargetIndex(fullCol, visibleCol, targetIndex, item.id);
  const sortOrder = computeMoveSortOrder(fullCol, fullIndex, item.id);

  // Skip no-op drop in the exact same position
  if (item.status === status) {
    const currentVisibleIndex = visibleCol.findIndex(i => i.id === item.id);
    if (currentVisibleIndex === targetIndex || currentVisibleIndex + 1 === targetIndex) {
      return;
    }
  }

  void moveCoordinator.enqueue(item.id, { status, sortOrder });
}

function handleDragEnd() {
  draggingItemId.value = null;
  dropTarget.value = null;
}

function moveItemToStatus(item: WorkItem, status: BoardStatus) {
  const fullCol = fullColumns.value[status];
  const sortOrder = computeMoveSortOrder(fullCol, fullCol.length, item.id);
  void moveCoordinator.enqueue(item.id, { status, sortOrder });
}

function reorderItem(item: WorkItem, direction: "up" | "down" | "top" | "bottom") {
  if (!BOARD_STATUSES.includes(item.status as BoardStatus)) return;
  const status = item.status as BoardStatus;
  const visibleCol = visibleColumns.value[status];
  const fullCol = fullColumns.value[status];
  const currentVisibleIndex = visibleCol.findIndex(i => i.id === item.id);
  if (currentVisibleIndex === -1) return;

  const remainingVisibleCount = visibleCol.length - 1;
  let targetVisibleIndex = currentVisibleIndex;
  if (direction === "up") targetVisibleIndex = Math.max(0, currentVisibleIndex - 1);
  else if (direction === "down") targetVisibleIndex = Math.min(remainingVisibleCount, currentVisibleIndex + 1);
  else if (direction === "top") targetVisibleIndex = 0;
  else if (direction === "bottom") targetVisibleIndex = remainingVisibleCount;

  const fullIndex = resolveFullColumnTargetIndex(fullCol, visibleCol, targetVisibleIndex, item.id);
  const sortOrder = computeMoveSortOrder(fullCol, fullIndex, item.id);
  void moveCoordinator.enqueue(item.id, { status, sortOrder });
}

async function moveItemToBacklog(item: WorkItem) {
  const previous = [...boardItems.value];
  boardItems.value = boardItems.value.filter(existing => existing.id !== item.id);
  try {
    await $fetch<WorkItem>(api(`items/${item.id}`), {
      method: "PATCH",
      body: { status: "backlog", sprintId: null },
    });
    toast.add({
      title: `${item.ref} returned to backlog`,
      color: "success",
    });
    await Promise.all([refreshPipeline(), refreshSummariesOnly()]);
  } catch (error) {
    boardItems.value = previous;
    toast.add({
      title: `Could not move ${item.ref}`,
      description: apiErrorMessage(error, "Try again in a moment."),
      color: "error",
    });
  }
}

// Sprint lifecycle actions
function openCreateSprint() {
  editingSprint.value = null;
  showSprintForm.value = true;
}

function openEditSprint(sprint: Sprint) {
  editingSprint.value = sprint;
  showSprintForm.value = true;
}

function openCompleteSprint(sprint: Sprint) {
  completingSprint.value = sprint;
  showCompleteModal.value = true;
}

function openDeleteSprint(sprint: Sprint) {
  deletingSprint.value = sprint;
  showDeleteModal.value = true;
}

function openCompletedSummary(sprint: Sprint) {
  viewingCompletedSprint.value = sprint;
  showCompletedSummaryModal.value = true;
}

async function startSprint(sprint: Sprint) {
  if (startingSprintId.value) return;
  startingSprintId.value = sprint.id;
  try {
    await $fetch<Sprint>(api(`sprints/${sprint.id}/start`), { method: "POST" });
    toast.add({
      title: `${sprint.name} started`,
      color: "success",
    });
    showSprintsDrawer.value = false;
    await fetchBoardData({ silent: true, includePipeline: true });
  } catch (error) {
    toast.add({
      title: "Sprint not started",
      description: apiErrorMessage(error, "Try again in a moment."),
      color: "error",
    });
  } finally {
    startingSprintId.value = null;
  }
}

function handleQuickAdded(item: WorkItem) {
  if (!boardItems.value.some(existing => existing.id === item.id)) {
    boardItems.value = [...boardItems.value, item];
  }
  void Promise.all([refreshPipeline(), refreshSummariesOnly()]);
}

function handleSprintSaved() {
  void fetchBoardData({ silent: true });
}

function handleSprintCompleted() {
  showSprintsDrawer.value = false;
  void fetchBoardData({ silent: true, includePipeline: true });
}

function handleSprintDeleted() {
  void fetchBoardData({ silent: true, includePipeline: true });
}

const activeSprintMenu = computed<DropdownMenuItem[][]>(() => {
  if (!activeSprint.value) return [];
  const sprint = activeSprint.value;
  return [
    [
      {
        label: "Edit active sprint",
        icon: "i-lucide-pencil",
        onSelect: () => openEditSprint(sprint),
      },
      {
        label: "Complete sprint",
        icon: "i-lucide-check",
        onSelect: () => openCompleteSprint(sprint),
      },
    ],
    [
      {
        label: "All sprints",
        icon: "i-lucide-calendar-range",
        onSelect: () => { showSprintsDrawer.value = true; },
      },
      {
        label: "New sprint",
        icon: "i-lucide-plus",
        onSelect: openCreateSprint,
      },
    ],
  ];
});

function clearFilters() {
  assigneeFilter.value = "all";
  projectFilter.value = "all";
}
</script>

<template>
  <WorkspacePage id="board" title="Sprint board">
    <template v-if="can('member')" #actions>
      <template v-if="activeSprint">
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-calendar-range"
          label="Sprints"
          class="hidden sm:inline-flex"
          @click="showSprintsDrawer = true"
        />
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-check"
          label="Complete sprint"
          class="hidden md:inline-flex"
          @click="openCompleteSprint(activeSprint)"
        />
        <UButton
          color="primary"
          size="sm"
          icon="i-lucide-plus"
          label="Add from backlog"
          @click="showQuickAddModal = true"
        />
        <UDropdownMenu :items="activeSprintMenu" :content="{ align: 'end' }">
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-ellipsis"
            aria-label="Sprint options"
          />
        </UDropdownMenu>
      </template>

      <UButton
        v-else-if="!isInitialLoading && !loadError && plannedSprints.length"
        color="neutral"
        variant="outline"
        size="sm"
        icon="i-lucide-plus"
        label="New sprint"
        @click="openCreateSprint"
      />
    </template>

    <WorkspaceEmptyState
      v-if="!can('member')"
      icon="i-lucide-lock"
      title="Members only"
      description="Requesters can submit and follow requests, while workspace members manage sprints and the board."
    >
      <UButton :to="path('request')" color="neutral" variant="outline" label="Go to requests" />
    </WorkspaceEmptyState>

    <div v-else-if="isInitialLoading" class="flex min-h-0 flex-1 flex-col gap-4">
      <div class="space-y-2 border-b border-default pb-3">
        <USkeleton class="h-5 w-48" />
        <USkeleton class="h-1 w-full" />
        <div class="flex gap-2">
          <USkeleton class="h-7 w-24" />
          <USkeleton class="h-7 w-36" />
          <USkeleton class="h-7 w-36" />
        </div>
      </div>
      <div class="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-4">
        <USkeleton v-for="n in 4" :key="n" class="h-72 lg:h-full" />
      </div>
    </div>

    <div
      v-else-if="loadError"
      class="flex flex-col items-start gap-3 border border-default bg-muted p-6"
      role="alert"
    >
      <p class="text-sm text-highlighted">{{ loadError }}</p>
      <UButton
        color="neutral"
        variant="outline"
        size="sm"
        label="Try again"
        @click="fetchBoardData()"
      />
    </div>

    <div v-else-if="activeSprint" class="flex min-h-[26rem] flex-1 flex-col gap-4 overflow-hidden">
      <BoardSprintHeader
        :sprint="activeSprint"
        :progress="sprintProgress"
        :members="members"
        :projects="projects"
        :current-user-id="user?.id ?? null"
        :assignee-filter="assigneeFilter"
        :project-filter="projectFilter"
        :visible-count="filteredItems.length"
        :total-count="boardItems.length"
        @update:assignee-filter="assigneeFilter = $event"
        @update:project-filter="projectFilter = $event"
        @clear-filters="clearFilters"
      />

      <div
        class="flex min-h-0 flex-1 snap-x snap-mandatory gap-3 overflow-x-auto pb-1 lg:grid lg:snap-none lg:grid-cols-4 lg:overflow-x-visible lg:pb-0"
      >
        <BoardColumn
          v-for="status in BOARD_STATUSES"
          :key="status"
          :status="status"
          :items="visibleColumns[status]"
          :dragging-item-id="draggingItemId"
          :drop-target-index="dropTarget?.status === status ? dropTarget.index : null"
          :saving-item-ids="savingItemIds"
          @open-item="panel.open($event)"
          @move-item-to-status="moveItemToStatus"
          @reorder-item="reorderItem"
          @move-item-to-backlog="moveItemToBacklog"
          @drag-start="handleDragStart"
          @drag-over-column="handleDragOverColumn"
          @drop-on-column="handleDropOnColumn"
          @drag-end="handleDragEnd"
        />
      </div>
    </div>

    <BoardOverview
      v-else
      :planned-sprints="plannedSprints"
      :completed-sprints="completedSprints"
      :summaries="summaries"
      :starting-sprint-id="startingSprintId"
      @create="openCreateSprint"
      @start="startSprint"
      @edit="openEditSprint"
      @delete="openDeleteSprint"
      @view-completed="openCompletedSummary"
    />

    <BoardSprintFormModal
      v-model:open="showSprintForm"
      :sprint="editingSprint"
      @saved="handleSprintSaved"
    />

    <BoardCompleteSprintModal
      v-model:open="showCompleteModal"
      :sprint="completingSprint"
      :done-count="sprintProgress.doneItems"
      :done-points="sprintProgress.donePoints"
      :unfinished-count="sprintProgress.unfinishedItems"
      :planned-sprints="plannedSprints"
      @completed="handleSprintCompleted"
    />

    <BoardDeleteSprintModal
      v-model:open="showDeleteModal"
      :sprint="deletingSprint"
      :queued-item-count="deletingSprint ? (summaries[deletingSprint.id]?.totalItems ?? 0) : 0"
      @deleted="handleSprintDeleted"
    />

    <BoardCompletedSprintModal
      v-model:open="showCompletedSummaryModal"
      :sprint="viewingCompletedSprint"
      :summary="viewingCompletedSprint ? (summaries[viewingCompletedSprint.id] ?? null) : null"
      @open-item="panel.open($event)"
    />

    <BoardQuickAddModal
      v-model:open="showQuickAddModal"
      :sprint="activeSprint"
      @added="handleQuickAdded"
    />

    <BoardSprintsDrawer
      v-model:open="showSprintsDrawer"
      :active-sprint="activeSprint"
      :planned-sprints="plannedSprints"
      :completed-sprints="completedSprints"
      :summaries="summaries"
      :starting-sprint-id="startingSprintId"
      @create="openCreateSprint"
      @edit="openEditSprint"
      @start="startSprint"
      @complete="openCompleteSprint"
      @delete="openDeleteSprint"
      @view-completed="openCompletedSummary"
    />
  </WorkspacePage>
</template>
