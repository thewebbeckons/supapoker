<script setup lang="ts">
import type { WorkItem, Sprint } from "#shared/types/planning";
import { choices, types } from "~/components/work/fields";
import { moveOrder } from "~/components/work/order";

definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
const { api, path, slug } = useWorkspace();
const { revision, open } = useWorkItemPanel();
const pipeline = usePipeline();
const { data, status, error, refresh } = useFetch<WorkItem[]>(() => api("items"), {
  query: { status: "backlog" }, default: () => [], watch: [revision],
});
const sprints = useFetch<Sprint[]>(() => api("sprints"), { default: () => [] });
const available = computed(() => sprints.data.value.filter(s => s.status !== "completed"));
const projects = computed(() => [...new Map(data.value.flatMap(row => row.project ? [[row.project.id, row.project] as const] : [])).values()]);
const search = ref("");
const project = ref<string | null>(null);
const type = ref<string | null>(null);
const needsEstimate = ref(false);
const visible = computed(() => data.value.filter(row =>
  (!project.value || row.project?.id === project.value) && (!type.value || row.type === type.value)
  && (!needsEstimate.value || row.estimate === null)
  && (row.ref + " " + row.title).toLowerCase().includes(search.value.trim().toLowerCase())));
const selected = ref<string[]>([]);
const sprint = ref<string | null>(null);
const dragging = ref("");
const busy = ref(false);
const failure = ref("");
watch(visible, rows => {
  const ids = new Set(rows.map(row => row.id));
  selected.value = selected.value.filter(id => ids.has(id));
});
watch(slug, () => { selected.value = []; sprint.value = project.value = null; });

async function change(ids: string[], body: { sprintId: string } | { sortOrder: number }) {
  if (busy.value) return;
  busy.value = true;
  failure.value = "";
  const url = api("items/");
  try {
    for (const id of ids) await $fetch(url + id, { method: "PATCH", body });
  } catch (err) {
    failure.value = apiErrorMessage(err, "Could not update the backlog.");
  } finally {
    await Promise.all([refresh(), pipeline.refresh()]);
    busy.value = false;
  }
}

function move(source: string, target?: WorkItem) {
  if (!target) return;
  const sortOrder = moveOrder(data.value, source, target.id);
  if (sortOrder !== null) void change([source], { sortOrder });
}
</script>

<template>
  <WorkspacePage id="backlog" title="Backlog">
    <template #actions><UButton :to="path('planning')" color="neutral" variant="outline" label="Estimate in poker" /></template>
    <div class="grid grid-cols-2 items-end gap-3 lg:grid-cols-[2fr_1fr_1fr_auto]">
      <UFormField label="Search" class="col-span-2 lg:col-span-1"><UInput v-model="search" type="search" class="w-full" placeholder="Title or reference" /></UFormField>
      <WorkSelect v-model="project" label="Project or asset" :options="choices(projects, 'All projects')" />
      <WorkSelect v-model="type" label="Type" :options="[{ value: null, label: 'All types' }, ...types]" />
      <UCheckbox v-model="needsEstimate" class="col-span-2 mb-2 lg:col-span-1" label="Needs estimate" />
    </div>
    <div v-if="selected.length" class="flex flex-wrap items-end gap-3 border-y border-default py-3">
      <span class="self-center text-sm">{{ selected.length }} selected</span>
      <p v-if="sprints.error.value" role="alert">Could not load sprints.</p>
      <UProgress v-else-if="sprints.status.value === 'pending'" />
      <template v-else-if="available.length">
        <WorkSelect v-model="sprint" label="Sprint" :options="choices(available, 'Choose sprint')" />
        <UButton label="Add to sprint" :disabled="!sprint" :loading="busy" @click="sprint && change([...selected], { sprintId: sprint })" />
      </template>
      <UButton v-else color="neutral" variant="outline" :to="path('board')" label="Create a sprint on the board" />
      <UButton color="neutral" variant="ghost" label="Clear selection" @click="selected = []" />
    </div>
    <p v-if="failure" role="alert" class="text-error">{{ failure }}</p>
    <UProgress v-if="busy || status === 'pending'" />
    <p v-if="error" role="alert">Could not load backlog. <UButton color="neutral" variant="outline" label="Retry" @click="refresh()" /></p>
    <ul v-else-if="visible.length" class="divide-y divide-default border-y border-default text-sm">
      <li v-for="(item, i) in visible" :key="item.id"
        class="flex flex-wrap items-center gap-2 py-2 hover:bg-elevated lg:flex-nowrap"
        :class="{ 'opacity-50': dragging === item.id }"
        :draggable="!busy" @dragstart="dragging = item.id; $event.dataTransfer?.setData('text/plain', item.ref)"
        @dragend="dragging = ''" @dragover.prevent @drop.prevent="move(dragging, item)">
        <UCheckbox
          :model-value="selected.includes(item.id)"
          :aria-label="'Select ' + item.ref"
          @update:model-value="selected = $event ? [...selected, item.id] : selected.filter(id => id !== item.id)"
        />
        <WorkTypeIcon :type="item.type" />
        <button class="flex min-w-0 flex-1 basis-3/4 items-baseline gap-2 text-left hover:underline lg:basis-0" @click="open(item.number)">
          <span class="font-mono text-xs whitespace-nowrap text-muted">{{ item.ref }}</span>
          <span class="whitespace-pre-wrap wrap-anywhere">{{ item.title }}</span>
        </button>
        <span class="w-1/4 truncate text-muted lg:w-1/6" :title="item.project?.name">{{ item.project?.name ?? "No project" }}</span>
        <WorkPriorityIcon :priority="item.priority" />
        <span class="w-1/4 truncate text-muted lg:w-1/6" :title="item.assignee?.name">{{ item.assignee?.name ?? "Unassigned" }}</span>
        <span class="ml-auto font-mono text-xs" :aria-label="item.estimate === null ? 'Needs estimate' : item.estimate + ' points'">{{ item.estimate ?? "—" }}</span>
        <div class="flex">
          <UButton v-for="step in [-1, 1]" :key="step" color="neutral" variant="ghost" size="xs"
            :icon="step < 0 ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'" :aria-label="'Move ' + item.ref + (step < 0 ? ' up' : ' down')"
            :disabled="!visible[i + step] || busy" @click="move(item.id, visible[i + step])" />
        </div>
      </li>
    </ul>
    <WorkspaceEmptyState v-else-if="status === 'success'" icon="i-lucide-layers" :title="data.length ? 'No matching items' : 'No accepted work yet'" :description="data.length ? 'Try another search or filter.' : 'Accept a request in triage to add it here.'" />
  </WorkspacePage>
</template>
