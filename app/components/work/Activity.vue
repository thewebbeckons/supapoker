<script setup lang="ts">
import type { Sprint, WorkItemActivity } from "#shared/types/planning";
import { WORK_ITEM_STATUS_DISPLAY, WORK_ITEM_PRIORITY_DISPLAY } from "#shared/utils/planning";

const props = defineProps<{ itemId: string; sprints: Sprint[] }>();
const { api } = useWorkspace();
const { revision } = useWorkItemPanel();
const { data: members } = useWorkspaceMembers();
const { data: projects } = useProjectOptions();
const url = api("items/" + props.itemId);
const { data, error, status, refresh } = useFetch<WorkItemActivity[]>(url + "/activity", { watch: [revision] });
const body = ref("");
const saving = ref(false);
const failure = ref("");

function summary({ kind, toValue: value }: WorkItemActivity) {
  switch (kind) {
    case "created": return "submitted this request";
    case "comment": return "commented";
    case "pull_request": return "updated a pull request";
    case "status": return "moved this to " + WORK_ITEM_STATUS_DISPLAY[value as keyof typeof WORK_ITEM_STATUS_DISPLAY]?.label;
    case "priority": return "set priority to " + WORK_ITEM_PRIORITY_DISPLAY[value as keyof typeof WORK_ITEM_PRIORITY_DISPLAY]?.label;
    case "estimate": return value ? "set the estimate to " + value : "cleared the estimate";
    case "assignee": return value ? "assigned this to " + (members.value.find(m => m.id === value)?.name ?? "a former member") : "removed the assignee";
    case "sprint": return value ? "added this to " + (props.sprints.find(s => s.id === value)?.name ?? "a past sprint") : "removed this from the sprint";
    case "project": return value ? "moved this to " + (projects.value.find(p => p.id === value)?.name ?? "an archived project") : "removed the project";
  }
}

async function comment() {
  saving.value = true;
  failure.value = "";
  try {
    await $fetch(url + "/comments", { method: "POST", body: { body: body.value } });
    body.value = "";
    await refresh();
  } catch (err) {
    failure.value = apiErrorMessage(err, "Could not post comment.");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <section class="space-y-3 border-t border-default pt-5 text-sm">
    <h2 class="font-medium text-highlighted">Activity</h2>
    <form class="space-y-2" @submit.prevent="comment">
      <UFormField label="Comment"><UTextarea v-model="body" required maxlength="5000" class="w-full" :disabled="saving" /></UFormField>
      <UButton type="submit" color="neutral" variant="outline" label="Post comment" :loading="saving" :disabled="!body.trim()" />
      <p v-if="failure" role="alert" class="text-error">{{ failure }}</p>
    </form>
    <UProgress v-if="status === 'pending'" />
    <p v-if="error" role="alert">Could not load activity. <UButton color="neutral" variant="outline" label="Retry" @click="refresh()" /></p>
    <ol class="divide-y divide-default">
      <li v-for="entry in data" :key="entry.id" class="py-3 wrap-anywhere">
        <p class="text-muted"><span class="font-medium text-highlighted">{{ entry.actor?.name ?? "System" }}</span> {{ summary(entry) }}</p>
        <time class="text-xs text-dimmed" :datetime="entry.createdAt">{{ new Date(entry.createdAt).toLocaleString() }}</time>
        <p v-if="entry.body" class="mt-2 whitespace-pre-wrap">{{ entry.body }}</p>
      </li>
    </ol>
  </section>
</template>
