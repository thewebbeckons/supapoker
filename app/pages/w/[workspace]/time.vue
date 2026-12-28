<script setup lang="ts">
import type { TimeEntry, WorkItem } from "#shared/types/planning";
import {
  addDays,
  formatLocalDate,
  getReportRangePreset,
  getWeekDays,
  getWeekStart,
  type TimeReport,
} from "~/components/time/-helpers";
import type { TimeEntryFormPayload } from "~/components/time/EntryModal.vue";
import type { ReportRangeSelection } from "~/components/time/ReportView.vue";
import type { CellClickEvent } from "~/components/time/WeekView.vue";

definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });

const { slug, workspace, api, can } = useWorkspace();
const { user } = useCurrentUser();
const { data: projects } = useProjectOptions();
const { data: members } = useWorkspaceMembers();
const { revision: panelRevision } = useWorkItemPanel();
const {
  timer,
  busy: timerBusy,
  formattedElapsed,
  isOverTenHours,
  revision: timerRevision,
  stop: stopTimer,
  discard: discardTimer,
  notifyChanged,
} = useTimer();

type ActiveTab = "week" | "report";
const activeTab = ref<ActiveTab>("week");

const todayDate = computed(() => formatLocalDate(new Date()));
const weekStart = ref(getWeekStart(formatLocalDate(new Date())));
const weekDays = computed(() => getWeekDays(weekStart.value));
const weekEnd = computed(() => addDays(weekStart.value, 6));

// Report state
const reportPreset = ref<ReportRangeSelection>("this_week");
const initialReportBounds = getReportRangePreset("this_week", formatLocalDate(new Date()));
const reportFrom = ref(initialReportBounds.from);
const reportTo = ref(initialReportBounds.to);
const reportProjectId = ref<string | null>(null);
const reportUserId = ref<string | null>(null);
const exportingCsv = ref(false);
const reportActionError = ref<string | null>(null);

// Work items for the manual entry modal
const { data: workItems, refresh: refreshWorkItems } = useAsyncData<WorkItem[]>(
  () => `time-work-items-${slug.value}`,
  async () => (can("member") ? $fetch<WorkItem[]>(api("items"), { query: { limit: 500 } }) : []),
  { default: () => [] },
);

watch(panelRevision, () => {
  if (can("member")) void refreshWorkItems();
});

// My week entries (caller's own completed entries for the selected week)
const weekEntries = ref<TimeEntry[]>([]);
const weekLoading = ref(false);
const weekError = ref<string | null>(null);

async function fetchWeekEntries() {
  if (!can("member") || !slug.value || !user.value?.id) return;
  weekLoading.value = true;
  weekError.value = null;
  try {
    weekEntries.value = await $fetch<TimeEntry[]>(api("time"), {
      query: {
        from: weekStart.value,
        to: weekEnd.value,
        userId: user.value.id,
        includeRunning: "false",
        limit: 1000,
      },
    });
  } catch (err) {
    weekError.value = apiErrorMessage(err, "Couldn't load your time entries.");
  } finally {
    weekLoading.value = false;
  }
}

// Report SQL aggregation
const reportData = ref<TimeReport | null>(null);
const reportLoading = ref(false);
const reportError = ref<string | null>(null);

async function fetchReport() {
  if (!can("member") || !slug.value) return;
  if (reportFrom.value > reportTo.value) return;
  reportLoading.value = true;
  reportError.value = null;
  try {
    const query: Record<string, string> = {
      from: reportFrom.value,
      to: reportTo.value,
    };
    if (reportProjectId.value) query.projectId = reportProjectId.value;
    if (reportUserId.value) query.userId = reportUserId.value;
    reportData.value = await $fetch<TimeReport>(api("time/report"), { query });
  } catch (err) {
    reportError.value = apiErrorMessage(err, "Couldn't load the time report.");
  } finally {
    reportLoading.value = false;
  }
}

watch(
  [() => slug.value, () => user.value?.id, weekStart, timerRevision, () => can("member")],
  () => {
    void fetchWeekEntries();
  },
  { immediate: true },
);

watch(
  [() => slug.value, activeTab, reportFrom, reportTo, reportProjectId, reportUserId, timerRevision, () => can("member")],
  () => {
    if (activeTab.value === "report") {
      void fetchReport();
    }
  },
  { immediate: true },
);

// Modal state
const modalOpen = ref(false);
const modalInitialDate = ref(formatLocalDate(new Date()));
const modalInitialProjectId = ref<string | null>(null);
const modalInitialWorkItemId = ref<string | null>(null);
const modalCellEntries = ref<TimeEntry[]>([]);
const modalSaving = ref(false);
const modalDeleting = ref(false);
const modalError = ref<string | null>(null);

function openNewEntryModal(date?: string) {
  modalInitialDate.value = date ?? todayDate.value;
  modalInitialProjectId.value = projects.value[0]?.id ?? null;
  modalInitialWorkItemId.value = null;
  modalCellEntries.value = [];
  modalError.value = null;
  modalOpen.value = true;
}

function openCellModal(cell: CellClickEvent) {
  modalInitialDate.value = cell.date;
  modalInitialProjectId.value = cell.projectId;
  modalInitialWorkItemId.value = cell.workItemId;
  modalCellEntries.value = cell.entries;
  modalError.value = null;
  modalOpen.value = true;
}

async function handleSaveEntry(payload: TimeEntryFormPayload) {
  modalSaving.value = true;
  modalError.value = null;
  try {
    if (payload.entryId) {
      await $fetch<TimeEntry>(api(`time/${payload.entryId}`), {
        method: "PATCH",
        body: {
          entryDate: payload.entryDate,
          durationSeconds: payload.durationSeconds,
          projectId: payload.projectId,
          workItemId: payload.workItemId,
          note: payload.note,
        },
      });
    } else {
      await $fetch<TimeEntry>(api("time"), {
        method: "POST",
        body: {
          entryDate: payload.entryDate,
          durationSeconds: payload.durationSeconds,
          projectId: payload.projectId,
          workItemId: payload.workItemId,
          note: payload.note,
        },
      });
    }
    modalOpen.value = false;
    notifyChanged();
  } catch (err) {
    modalError.value = apiErrorMessage(err, "Couldn't save the time entry.");
  } finally {
    modalSaving.value = false;
  }
}

async function handleDeleteEntry(entryId: string) {
  modalDeleting.value = true;
  modalError.value = null;
  try {
    await $fetch(api(`time/${entryId}`), { method: "DELETE" });
    modalOpen.value = false;
    notifyChanged();
  } catch (err) {
    modalError.value = apiErrorMessage(err, "Couldn't delete the time entry.");
  } finally {
    modalDeleting.value = false;
  }
}

function handleSelectReportPreset(preset: ReportRangeSelection) {
  reportPreset.value = preset;
  if (preset !== "custom") {
    const bounds = getReportRangePreset(preset, todayDate.value);
    reportFrom.value = bounds.from;
    reportTo.value = bounds.to;
  }
}

function handleUpdateCustomRange(payload: { from: string; to: string }) {
  reportPreset.value = "custom";
  reportFrom.value = payload.from;
  reportTo.value = payload.to;
}

async function handleExportCsv() {
  exportingCsv.value = true;
  reportActionError.value = null;
  try {
    const params = new URLSearchParams({
      from: reportFrom.value,
      to: reportTo.value,
    });
    if (reportProjectId.value) params.set("projectId", reportProjectId.value);
    if (reportUserId.value) params.set("userId", reportUserId.value);

    const response = await fetch(`${api("time/export")}?${params.toString()}`, {
      credentials: "same-origin",
    });
    if (!response.ok) {
      throw new Error(`Export failed (${response.status}).`);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slug.value}-time-${reportFrom.value}-to-${reportTo.value}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (err) {
    reportActionError.value = err instanceof Error ? err.message : "Couldn't export CSV.";
  } finally {
    exportingCsv.value = false;
  }
}

const isTimerInOtherWorkspace = computed(() =>
  Boolean(timer.value && workspace.value && timer.value.workspace.slug !== workspace.value.slug),
);
</script>

<template>
  <WorkspacePage id="time" title="Time">
    <template v-if="can('member')" #actions>
      <UButton
        color="primary"
        icon="i-lucide-plus"
        label="Log time"
        :disabled="projects.length === 0"
        @click="openNewEntryModal()"
      />
    </template>

    <template v-if="can('member')" #toolbar>
      <div class="flex items-center gap-1" role="tablist" aria-label="Time views">
        <button
          id="time-tab-week"
          type="button"
          role="tab"
          :aria-selected="activeTab === 'week'"
          aria-controls="time-panel-week"
          class="cursor-pointer border-b-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary"
          :class="activeTab === 'week'
            ? 'border-signal-500 text-highlighted'
            : 'border-transparent text-muted hover:text-highlighted'"
          @click="activeTab = 'week'"
        >
          My week
        </button>
        <button
          id="time-tab-report"
          type="button"
          role="tab"
          :aria-selected="activeTab === 'report'"
          aria-controls="time-panel-report"
          class="cursor-pointer border-b-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary"
          :class="activeTab === 'report'
            ? 'border-signal-500 text-highlighted'
            : 'border-transparent text-muted hover:text-highlighted'"
          @click="activeTab = 'report'"
        >
          Report
        </button>
      </div>
    </template>

    <WorkspaceEmptyState
      v-if="!can('member')"
      icon="i-lucide-lock"
      title="Time tracking is for workspace members"
      description="Ask a workspace admin if you need member access."
    />

    <div v-else class="space-y-4">
      <!-- Compact mobile/narrow banner when a timer is running (sidebar is collapsed on narrow screens) -->
      <div
        v-if="timer"
        class="flex flex-wrap items-center justify-between gap-2 border border-default bg-elevated px-3 py-2 lg:hidden"
        :class="isOverTenHours ? 'border-l-2 border-l-warning' : 'border-l-2 border-l-signal-500'"
      >
        <div class="min-w-0 space-y-0.5">
          <div class="flex items-center gap-2">
            <span
              class="size-1.5 shrink-0"
              :class="isOverTenHours ? 'bg-warning' : 'bg-signal-400'"
              aria-hidden="true"
            />
            <span class="font-mono text-sm font-medium text-highlighted">{{ formattedElapsed }}</span>
            <span class="truncate text-xs text-muted">{{ timer.project.name }}</span>
          </div>
          <p v-if="isTimerInOtherWorkspace" class="text-xs text-muted">
            Running in {{ timer.workspace.name }}
          </p>
          <p v-if="isOverTenHours" class="text-xs text-warning">
            Running for over 10 hours. Check if you meant to stop it.
          </p>
        </div>
        <div class="flex items-center gap-1.5">
          <UButton color="neutral" variant="outline" size="xs" icon="i-lucide-square" label="Stop" :loading="timerBusy" @click="stopTimer()" />
          <UButton color="neutral" variant="ghost" size="xs" label="Discard" :disabled="timerBusy" @click="discardTimer()" />
        </div>
      </div>

      <div
        v-if="activeTab === 'week'"
        id="time-panel-week"
        role="tabpanel"
        aria-labelledby="time-tab-week"
      >
        <TimeWeekView
          :week-days="weekDays"
          :today-date="todayDate"
          :entries="weekEntries"
          :loading="weekLoading"
          :error="weekError"
          :has-projects="projects.length > 0"
          @prev-week="weekStart = addDays(weekStart, -7)"
          @next-week="weekStart = addDays(weekStart, 7)"
          @this-week="weekStart = getWeekStart(todayDate)"
          @retry="fetchWeekEntries"
          @select-cell="openCellModal"
          @log-new="openNewEntryModal"
        />
      </div>

      <div
        v-else
        id="time-panel-report"
        role="tabpanel"
        aria-labelledby="time-tab-report"
      >
        <TimeReportView
          :report="reportData"
          :preset="reportPreset"
          :from="reportFrom"
          :to="reportTo"
          :project-id="reportProjectId"
          :user-id="reportUserId"
          :projects="projects"
          :members="members"
          :loading="reportLoading"
          :exporting="exportingCsv"
          :error="reportError || reportActionError"
          @select-preset="handleSelectReportPreset"
          @update-custom-range="handleUpdateCustomRange"
          @update-project="reportProjectId = $event"
          @update-user="reportUserId = $event"
          @export-csv="handleExportCsv"
          @retry="fetchReport"
        />
      </div>

      <TimeEntryModal
        v-model:open="modalOpen"
        :initial-date="modalInitialDate"
        :initial-project-id="modalInitialProjectId"
        :initial-work-item-id="modalInitialWorkItemId"
        :cell-entries="modalCellEntries"
        :projects="projects"
        :work-items="workItems"
        :saving="modalSaving"
        :deleting="modalDeleting"
        :error="modalError"
        @save="handleSaveEntry"
        @delete="handleDeleteEntry"
      />
    </div>
  </WorkspacePage>
</template>
