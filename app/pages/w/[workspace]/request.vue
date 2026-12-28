<script setup lang="ts">
import type { WorkItem } from "#shared/types/planning";
import { choices, priorities, types } from "~/components/work/fields";

definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
const { api, can, slug } = useWorkspace();
const { revision, open } = useWorkItemPanel();
const pipeline = usePipeline();
const projects = useProjectOptions();
const { data, error, status, refresh } = useFetch<WorkItem[]>(() => api("requests"), { watch: [revision] });
const initial = () => ({ title: "", description: "", type: "feature", priority: "none", projectId: null as string | null });
const form = ref(initial());
const saving = ref(false);
const failure = ref("");
const toast = useToast();
watch(slug, () => { form.value = initial(); failure.value = ""; });

async function submit() {
  saving.value = true;
  failure.value = "";
  try {
    const item = await $fetch<WorkItem>(api("requests"), { method: "POST", body: form.value });
    form.value = initial();
    toast.add({ title: item.ref + " submitted for triage" });
    await Promise.all([refresh(), pipeline.refresh()]);
  } catch (err) {
    failure.value = apiErrorMessage(err, "Could not submit your request.");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <WorkspacePage id="request" title="Request">
    <div class="mx-auto w-full max-w-2xl space-y-10">
      <form class="space-y-4" @submit.prevent="submit">
        <h2 class="text-xl font-medium text-highlighted">What can we help with?</h2>
        <UFormField label="Title" required>
          <UInput v-model="form.title" class="w-full" required maxlength="240" placeholder="Summarize your request" />
        </UFormField>
        <UFormField label="What do you need and why?" required>
          <UTextarea v-model="form.description" class="w-full" required maxlength="20000" :rows="5" placeholder="Describe the problem and who it affects." />
        </UFormField>
        <div class="grid gap-3 sm:grid-cols-3">
          <WorkSelect v-model="form.type" label="Type" :options="types" />
          <WorkSelect v-model="form.projectId" label="Project or asset" :options="choices(projects.data.value, 'Not sure')" />
          <WorkSelect v-model="form.priority" label="Urgency" :options="priorities" />
        </div>
        <p v-if="projects.error.value" role="alert">Projects unavailable. You can still submit a request.</p>
        <p v-if="failure" role="alert" class="text-error">{{ failure }}</p>
        <UButton type="submit" label="Submit request" :loading="saving" :disabled="!form.title.trim() || !form.description.trim()" />
      </form>
      <section class="space-y-3">
        <h2 class="font-medium text-highlighted">Your requests</h2>
        <UProgress v-if="status === 'pending'" />
        <p v-if="error" role="alert">Could not load your requests. <UButton color="neutral" variant="outline" label="Retry" @click="refresh()" /></p>
        <ul v-else-if="data?.length" class="divide-y divide-default border-y border-default text-sm">
          <li v-for="item in data" :key="item.id" class="py-3">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-xs text-muted">{{ item.ref }}</span>
              <component :is="can('member') ? 'button' : 'span'" class="flex-1 text-left whitespace-pre-wrap wrap-anywhere" @click="can('member') && open(item.number)">{{ item.title }}</component>
              <WorkStatusBadge :status="item.status" />
            </div>
            <p v-if="item.status === 'declined'" class="mt-2 whitespace-pre-wrap text-muted wrap-anywhere">{{ item.declineReason }}</p>
          </li>
        </ul>
        <WorkspaceEmptyState v-else-if="status === 'success'" icon="i-lucide-inbox" title="No requests yet" description="Follow the status of your requests here." />
      </section>
    </div>
  </WorkspacePage>
</template>
