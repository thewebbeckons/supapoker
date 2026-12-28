<script setup lang="ts">
import type { ProjectRef, TimeEntry } from "#shared/types/planning";
import { formatDuration } from "#shared/utils/planning";
import {
  formatDateRangeLabel,
  formatDurationDetailed,
  type WeekDay,
} from "./-helpers";

export interface CellClickEvent {
  date: string;
  projectId: string | null;
  workItemId: string | null;
  entries: TimeEntry[];
}

interface TimesheetRow {
  key: string;
  project: ProjectRef;
  workItem: TimeEntry["workItem"];
  byDate: Map<string, TimeEntry[]>;
  totalSeconds: number;
}

const props = defineProps<{
  weekDays: WeekDay[];
  todayDate: string;
  entries: TimeEntry[];
  loading: boolean;
  error: string | null;
  hasProjects: boolean;
}>();

const emit = defineEmits<{
  (e: "prev-week" | "next-week" | "this-week" | "retry"): void;
  (e: "select-cell", payload: CellClickEvent): void;
  (e: "log-new", date?: string): void;
}>();

const { open: openWorkItem } = useWorkItemPanel();

const weekRangeLabel = computed(() => {
  const first = props.weekDays[0]?.date;
  const last = props.weekDays[6]?.date;
  return first && last ? formatDateRangeLabel(first, last) : "";
});

const isCurrentWeek = computed(() =>
  props.weekDays.some(day => day.date === props.todayDate),
);

const rows = computed<TimesheetRow[]>(() => {
  const grouped = new Map<string, TimesheetRow>();

  for (const entry of props.entries) {
    if (entry.durationSeconds === null) continue;
    const key = `${entry.project.id}::${entry.workItem?.id ?? ""}`;
    let row = grouped.get(key);
    if (!row) {
      row = {
        key,
        project: entry.project,
        workItem: entry.workItem,
        byDate: new Map(),
        totalSeconds: 0,
      };
      grouped.set(key, row);
    }
    const dayList = row.byDate.get(entry.entryDate) ?? [];
    dayList.push(entry);
    row.byDate.set(entry.entryDate, dayList);
    row.totalSeconds += entry.durationSeconds;
  }

  return [...grouped.values()].sort((a, b) => {
    const projectCmp = a.project.name.localeCompare(b.project.name);
    if (projectCmp !== 0) return projectCmp;
    if (!a.workItem && !b.workItem) return 0;
    if (!a.workItem) return -1;
    if (!b.workItem) return 1;
    return a.workItem.ref.localeCompare(b.workItem.ref);
  });
});

const dailyTotals = computed<Map<string, number>>(() => {
  const totals = new Map<string, number>();
  for (const day of props.weekDays) {
    totals.set(day.date, 0);
  }
  for (const entry of props.entries) {
    if (entry.durationSeconds === null) continue;
    totals.set(entry.entryDate, (totals.get(entry.entryDate) ?? 0) + entry.durationSeconds);
  }
  return totals;
});

const entriesByDay = computed<Map<string, TimeEntry[]>>(() => {
  const map = new Map<string, TimeEntry[]>();
  for (const day of props.weekDays) {
    map.set(day.date, []);
  }
  for (const entry of props.entries) {
    if (entry.durationSeconds === null) continue;
    const list = map.get(entry.entryDate);
    if (list) list.push(entry);
  }
  return map;
});

const weeklyTotalSeconds = computed(() =>
  props.entries.reduce((sum, entry) => sum + (entry.durationSeconds ?? 0), 0),
);

function cellSeconds(row: TimesheetRow, date: string): number {
  const list = row.byDate.get(date);
  if (!list?.length) return 0;
  return list.reduce((sum, entry) => sum + (entry.durationSeconds ?? 0), 0);
}

function handleCellClick(row: TimesheetRow, date: string) {
  emit("select-cell", {
    date,
    projectId: row.project.id,
    workItemId: row.workItem?.id ?? null,
    entries: row.byDate.get(date) ?? [],
  });
}

function openItemFromRef(refText: string) {
  const raw = refText.split("-").at(-1);
  const num = Number(raw);
  if (Number.isInteger(num) && num > 0) {
    void openWorkItem(num);
  }
}
</script>

<template>
  <div class="space-y-4">
    <!-- Week navigation and summary -->
    <div class="flex flex-wrap items-center justify-between gap-3 border border-default bg-muted px-3 py-2.5">
      <div class="flex flex-wrap items-center gap-2">
        <div class="flex items-center" role="group" aria-label="Week navigation">
          <UButton
            color="neutral"
            variant="outline"
            size="xs"
            square
            icon="i-lucide-chevron-left"
            aria-label="Previous week"
            @click="emit('prev-week')"
          />
          <UButton
            color="neutral"
            variant="outline"
            size="xs"
            label="This week"
            :disabled="isCurrentWeek"
            class="-ms-px"
            @click="emit('this-week')"
          />
          <UButton
            color="neutral"
            variant="outline"
            size="xs"
            square
            icon="i-lucide-chevron-right"
            aria-label="Next week"
            class="-ms-px"
            @click="emit('next-week')"
          />
        </div>

        <h2 class="text-sm font-medium text-highlighted">
          {{ weekRangeLabel }}
        </h2>
      </div>

      <div class="flex items-center gap-3 text-xs">
        <span class="text-muted">Week total</span>
        <span class="font-mono text-sm font-medium text-highlighted">
          {{ formatDuration(weeklyTotalSeconds) }}
        </span>
      </div>
    </div>

    <!-- Error state -->
    <div
      v-if="error"
      class="flex flex-wrap items-center justify-between gap-3 border border-error/40 bg-muted px-4 py-3 text-sm"
      role="alert"
    >
      <p class="text-error">{{ error }}</p>
      <UButton color="neutral" variant="outline" size="xs" label="Retry" @click="emit('retry')" />
    </div>

    <!-- Loading state -->
    <div v-else-if="loading && entries.length === 0" class="border border-default bg-muted">
      <div class="divide-y divide-default">
        <div v-for="n in 4" :key="n" class="flex items-center justify-between gap-4 px-4 py-3.5">
          <div class="h-3.5 w-44 animate-pulse bg-elevated" />
          <div class="flex gap-3">
            <div v-for="d in 4" :key="d" class="h-3.5 w-10 animate-pulse bg-elevated" />
          </div>
        </div>
      </div>
    </div>

    <!-- Empty state -->
    <WorkspaceEmptyState
      v-else-if="rows.length === 0"
      icon="i-lucide-clock"
      title="No time logged this week"
      :description="hasProjects
        ? 'Log an entry manually or start the timer in the sidebar.'
        : 'Create a project or asset first, then log time against it.'"
    >
      <UButton
        v-if="hasProjects"
        color="neutral"
        variant="outline"
        icon="i-lucide-plus"
        label="Log time"
        @click="emit('log-new')"
      />
    </WorkspaceEmptyState>

    <template v-else>
      <!-- Desktop Monday-to-Sunday grid -->
      <div class="hidden overflow-x-auto border border-default bg-muted md:block">
        <table class="w-full min-w-[46rem] border-collapse text-sm">
          <thead>
            <tr class="border-b border-default bg-elevated text-left text-xs font-medium text-muted">
              <th scope="col" class="w-64 px-3 py-2.5 font-medium">
                Project / item
              </th>
              <th
                v-for="day in weekDays"
                :key="day.date"
                scope="col"
                class="w-20 border-l border-default px-2 py-2.5 text-right font-medium"
                :class="day.date === todayDate ? 'text-signal-400' : ''"
              >
                <div>{{ day.shortWeekday }}</div>
                <div class="font-mono text-[11px]" :class="day.date === todayDate ? 'text-signal-400' : 'text-dimmed'">
                  {{ day.shortMonth }} {{ day.dayOfMonth }}
                </div>
              </th>
              <th scope="col" class="w-24 border-l border-default px-3 py-2.5 text-right font-medium text-highlighted">
                Total
              </th>
            </tr>
          </thead>

          <tbody class="divide-y divide-default">
            <tr v-for="row in rows" :key="row.key" class="transition-colors hover:bg-elevated/50">
              <th scope="row" class="px-3 py-2.5 text-left font-normal">
                <div class="flex items-center gap-1.5">
                  <span class="truncate text-sm font-medium text-highlighted">{{ row.project.name }}</span>
                  <span
                    v-if="row.project.kind === 'asset'"
                    class="shrink-0 border border-default px-1 py-0.5 text-[10px] text-dimmed"
                  >
                    Asset
                  </span>
                </div>
                <div v-if="row.workItem" class="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                  <button
                    type="button"
                    class="shrink-0 cursor-pointer font-mono text-toned hover:text-signal-400 focus-visible:outline-2 focus-visible:outline-primary"
                    @click="openItemFromRef(row.workItem.ref)"
                  >
                    {{ row.workItem.ref }}
                  </button>
                  <span class="truncate">{{ row.workItem.title }}</span>
                </div>
              </th>

              <td
                v-for="day in weekDays"
                :key="day.date"
                class="border-l border-default p-0 text-right align-middle"
                :class="day.date === todayDate ? 'bg-elevated/40' : ''"
              >
                <button
                  type="button"
                  class="group flex h-full min-h-12 w-full cursor-pointer flex-col items-end justify-center px-2 py-2 font-mono text-xs transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
                  :class="cellSeconds(row, day.date) > 0 ? 'text-highlighted' : 'text-dimmed'"
                  :aria-label="cellSeconds(row, day.date) > 0
                    ? `Edit time for ${row.project.name}${row.workItem ? ` ${row.workItem.ref}` : ''} on ${day.fullWeekday} ${day.shortMonth} ${day.dayOfMonth}: ${formatDurationDetailed(cellSeconds(row, day.date))}`
                    : `Add time for ${row.project.name}${row.workItem ? ` ${row.workItem.ref}` : ''} on ${day.fullWeekday} ${day.shortMonth} ${day.dayOfMonth}`"
                  @click="handleCellClick(row, day.date)"
                >
                  <template v-if="cellSeconds(row, day.date) > 0">
                    <span>{{ formatDuration(cellSeconds(row, day.date)) }}</span>
                    <span
                      v-if="(row.byDate.get(day.date)?.length ?? 0) > 1"
                      class="text-[10px] text-dimmed"
                    >
                      {{ row.byDate.get(day.date)?.length }} entries
                    </span>
                  </template>
                  <template v-else>
                    <span class="group-hover:hidden">—</span>
                    <span class="hidden text-signal-400 group-hover:inline">+</span>
                  </template>
                </button>
              </td>

              <td class="border-l border-default px-3 py-2.5 text-right font-mono text-xs font-medium text-highlighted">
                {{ formatDuration(row.totalSeconds) }}
              </td>
            </tr>
          </tbody>

          <tfoot>
            <tr class="border-t border-default bg-elevated">
              <th scope="row" class="px-3 py-2.5 text-left text-xs font-medium text-muted">
                Daily total
              </th>
              <td
                v-for="day in weekDays"
                :key="day.date"
                class="border-l border-default px-2 py-2.5 text-right font-mono text-xs"
                :class="(dailyTotals.get(day.date) ?? 0) > 0 ? 'text-highlighted' : 'text-dimmed'"
              >
                {{ (dailyTotals.get(day.date) ?? 0) > 0 ? formatDuration(dailyTotals.get(day.date) ?? 0) : "—" }}
              </td>
              <td class="border-l border-default px-3 py-2.5 text-right font-mono text-sm font-medium text-signal-400">
                {{ formatDuration(weeklyTotalSeconds) }}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <!-- Narrow-screen day-by-day list (375px-friendly) -->
      <div class="divide-y divide-default border border-default bg-muted md:hidden">
        <section
          v-for="day in weekDays"
          :key="day.date"
          :aria-label="`${day.fullWeekday}, ${day.shortMonth} ${day.dayOfMonth}`"
        >
          <div class="flex items-center justify-between gap-2 bg-elevated px-3 py-2">
            <div class="flex items-baseline gap-2">
              <h3
                class="text-xs font-medium"
                :class="day.date === todayDate ? 'text-signal-400' : 'text-highlighted'"
              >
                {{ day.fullWeekday }}
              </h3>
              <span class="font-mono text-xs text-dimmed">
                {{ day.shortMonth }} {{ day.dayOfMonth }}
              </span>
            </div>

            <div class="flex items-center gap-2">
              <span class="font-mono text-xs text-muted">
                {{ formatDuration(dailyTotals.get(day.date) ?? 0) }}
              </span>
              <UButton
                v-if="hasProjects"
                color="neutral"
                variant="ghost"
                size="xs"
                icon="i-lucide-plus"
                :aria-label="`Add time on ${day.fullWeekday} ${day.shortMonth} ${day.dayOfMonth}`"
                @click="emit('log-new', day.date)"
              />
            </div>
          </div>

          <ul
            v-if="(entriesByDay.get(day.date)?.length ?? 0) > 0"
            class="divide-y divide-default"
            role="list"
          >
            <li v-for="entry in entriesByDay.get(day.date)" :key="entry.id">
              <button
                type="button"
                class="flex w-full cursor-pointer items-start justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
                @click="emit('select-cell', {
                  date: entry.entryDate,
                  projectId: entry.project.id,
                  workItemId: entry.workItem?.id ?? null,
                  entries: [entry],
                })"
              >
                <div class="min-w-0 space-y-0.5">
                  <p class="truncate text-sm font-medium text-highlighted">
                    {{ entry.project.name }}
                  </p>
                  <p v-if="entry.workItem" class="truncate text-xs text-muted">
                    <span class="font-mono text-toned">{{ entry.workItem.ref }}</span>
                    <span class="mx-1 text-dimmed">·</span>
                    <span>{{ entry.workItem.title }}</span>
                  </p>
                  <p v-if="entry.note" class="truncate text-xs text-dimmed">
                    {{ entry.note }}
                  </p>
                </div>
                <span class="shrink-0 font-mono text-xs font-medium text-highlighted">
                  {{ formatDuration(entry.durationSeconds ?? 0) }}
                </span>
              </button>
            </li>
          </ul>

          <p v-else class="px-3 py-2 text-xs text-dimmed">
            No time logged
          </p>
        </section>
      </div>
    </template>
  </div>
</template>
