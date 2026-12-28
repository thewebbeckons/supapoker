<script setup lang="ts">
import type { WorkItem, Sprint } from "#shared/types/planning";
import { WORK_ITEM_STATUSES, WORK_ITEM_STATUS_DISPLAY } from "#shared/utils/planning";
import { choices, classification } from "./fields";

const props = defineProps<{ number: number }>();
const { api, path } = useWorkspace();
const { notifyChanged } = useWorkItemPanel();
const pipeline = usePipeline();
const statuses = WORK_ITEM_STATUSES.map(value => ({ value, label: WORK_ITEM_STATUS_DISPLAY[value].label }));
const { data, status, error, refresh } = useFetch<WorkItem[]>(api("items"), { query: { number: props.number } });
const item = computed(() => data.value?.[0]);
const sprints = useFetch<Sprint[]>(api("sprints"), { default: () => [] });
const available = computed(() => sprints.data.value.filter(s => s.status !== "completed" || s.id === item.value?.sprintId));

function edit(row: WorkItem) {
  return {
    ...classification(row), title: row.title, description: row.description ?? "",
    status: row.status, sprintId: row.sprintId, declineReason: row.declineReason ?? "",
    estimate: row.estimate?.toString() ?? "",
  };
}

const draft = ref<ReturnType<typeof edit>>();
watch(item, row => { draft.value = row && edit(row); }, { immediate: true });
const saving = ref(false);
const failure = ref("");
const sprintRequired = ref(false);
const toast = useToast();

async function save() {
  const form = draft.value;
  if (!item.value || !form || saving.value) return;
  const original = edit(item.value);
  const patch: Record<string, string | number | null> = Object.fromEntries(Object.entries(form).filter(([key, value]) => original[key as keyof typeof original] !== value));
  if ("estimate" in patch) patch.estimate = form.estimate === "" ? null : Number(form.estimate);
  if (form.status !== "declined") delete patch.declineReason;
  if (!Object.keys(patch).length) return;
  saving.value = true;
  failure.value = "";
  sprintRequired.value = false;
  try {
    const saved = await $fetch<WorkItem>(api("items/" + item.value.id), { method: "PATCH", body: patch });
    data.value = [saved];
    notifyChanged();
    toast.add({ title: saved.ref + " updated" });
    await pipeline.refresh();
  } catch (err) {
    sprintRequired.value = (err as { data?: { data?: { code?: string } } }).data?.data?.code === "SPRINT_REQUIRED";
    failure.value = apiErrorMessage(err, "Could not save changes.");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <UProgress v-if="status === 'pending'" />
  <p v-else-if="error || !item || !draft" role="alert">Could not find this item. <UButton color="neutral" variant="outline" label="Retry" @click="refresh()" /></p>
  <div v-else class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
      <span class="wrap-anywhere">Requested by {{ item.requester?.name ?? "Former member" }}</span>
      <TimeTimerButton :project-id="item.project?.id ?? null" :work-item-id="item.id" />
    </div>
    <form class="space-y-4" @submit.prevent="save">
      <UFormField label="Title"><UInput v-model="draft.title" required maxlength="240" class="w-full" /></UFormField>
      <UFormField label="Description"><UTextarea v-model="draft.description" :rows="5" maxlength="20000" class="w-full" /></UFormField>
      <div class="grid grid-cols-2 gap-3">
        <WorkSelect v-model="draft.status" label="Status" :options="statuses" />
        <WorkSelect v-model="draft.sprintId" label="Sprint" :options="choices(available, 'No sprint')" />
        <WorkClassification v-model="draft" />
        <label class="grid gap-1 text-sm text-muted">Estimate<input v-model="draft.estimate" type="number" min="0" max="1000" step="any" placeholder="Points" class="h-9 w-full border border-default px-2 text-highlighted" /></label>
      </div>
      <p v-if="sprints.error.value" role="alert">Could not load sprints.</p>
      <UFormField v-if="draft.status === 'declined'" label="Reason shown to the requester" required>
        <UTextarea v-model="draft.declineReason" class="w-full" maxlength="1000" required />
      </UFormField>
      <p v-if="failure" role="alert" class="text-error">
        {{ sprintRequired ? "Start a sprint before moving work onto the board." : failure }}
        <NuxtLink v-if="sprintRequired" :to="path('board')" class="underline">Open sprint board</NuxtLink>
      </p>
      <UButton type="submit" label="Save changes" :loading="saving" :disabled="!draft.title.trim() || (draft.status === 'declined' && !draft.declineReason.trim())" />
    </form>
    <ReviewItemPullRequests :work-item-id="item.id" />
    <WorkActivity :item-id="item.id" :sprints="sprints.data.value" />
  </div>
</template>
