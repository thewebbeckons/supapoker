<script setup lang="ts">
import type { WorkItem } from "#shared/types/planning";
import { classification } from "~/components/work/fields";

definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
const { api } = useWorkspace();
const { revision, open, openNumber } = useWorkItemPanel();
const pipeline = usePipeline();
const { data, status, error, refresh } = useFetch<WorkItem[]>(() => api("items"), {
  query: { status: "triage" }, watch: [revision], default: () => [],
});
const index = ref(0);
const current = computed(() => data.value[Math.min(index.value, data.value.length - 1)]);
const fields = ref<ReturnType<typeof classification>>();
const declining = ref(false);
const reason = ref("");
const failure = ref("");
const saving = ref(false);
const reasonInput = ref<HTMLTextAreaElement>();
const list = ref<HTMLElement>();

watch(current, item => {
  fields.value = item && classification(item);
  declining.value = false;
  reason.value = failure.value = "";
}, { immediate: true });

function select(i: number) {
  index.value = Math.max(0, Math.min(i, data.value.length - 1));
  nextTick(() => list.value?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" }));
}

function decline() {
  declining.value = true;
  nextTick(() => reasonInput.value?.focus());
}

async function decide(status: "backlog" | "declined") {
  if (!current.value || saving.value || (status === "declined" && !reason.value.trim())) return;
  saving.value = true;
  failure.value = "";
  try {
    await $fetch(api("items/" + current.value.id), {
      method: "PATCH", body: { ...fields.value, status, declineReason: status === "declined" ? reason.value : null },
    });
    await Promise.all([refresh(), pipeline.refresh()]);
    select(index.value);
  } catch (err) {
    failure.value = apiErrorMessage(err, "Could not update this request.");
  } finally {
    saving.value = false;
  }
}

function shortcut(event: KeyboardEvent) {
  if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.repeat || event.isComposing
    || saving.value || openNumber.value || !current.value || declining.value
    || (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable], [role=dialog]"))) return;
  if (event.key === "j") select(index.value + 1);
  if (event.key === "k") select(index.value - 1);
  if (event.key === "a") void decide("backlog");
  if (event.key === "d") decline();
}
onMounted(() => window.addEventListener("keydown", shortcut));
onBeforeUnmount(() => window.removeEventListener("keydown", shortcut));
</script>

<template>
  <WorkspacePage id="triage" title="Triage">
    <template #actions><span class="hidden text-xs text-muted md:block">J / K navigate · A accept · D decline</span></template>
    <UProgress v-if="status === 'pending' && !data.length" />
    <p v-else-if="error" role="alert">Could not load triage. <UButton color="neutral" variant="outline" label="Retry" @click="refresh()" /></p>
    <div v-else-if="current && fields" class="grid items-start border border-default lg:grid-cols-[minmax(16rem,35%)_1fr]">
      <nav ref="list" aria-label="Requests" class="max-h-48 divide-y divide-default overflow-auto border-b border-default lg:max-h-[75dvh] lg:border-b-0">
        <button v-for="(item, i) in data" :key="item.id" :disabled="saving" :aria-current="current.id === item.id"
          class="block w-full space-y-1 border-l-2 border-transparent p-3 text-left text-sm hover:bg-elevated focus-visible:-outline-offset-2 aria-current:border-primary aria-current:bg-elevated"
          @click="select(i)">
          <span class="flex items-center gap-2 font-mono text-xs text-muted"><WorkTypeIcon :type="item.type" />{{ item.ref }}<WorkPriorityIcon :priority="item.priority" /></span>
          <span class="block truncate">{{ item.title }}</span>
        </button>
      </nav>
      <section class="min-w-0 space-y-5 border-default p-4 lg:border-l lg:p-6">
        <div aria-live="polite">
          <UButton color="neutral" variant="ghost" class="font-mono" :label="current.ref" trailing-icon="i-lucide-arrow-up-right" @click="open(current.number)" />
          <h2 class="text-xl font-medium whitespace-pre-wrap text-highlighted wrap-anywhere">{{ current.title }}</h2>
          <p class="mt-1 text-sm text-muted wrap-anywhere">{{ current.requester?.name ?? "Former member" }} · {{ new Date(current.createdAt).toLocaleDateString() }}</p>
        </div>
        <p class="text-sm whitespace-pre-wrap wrap-anywhere">{{ current.description }}</p>
        <fieldset :disabled="saving" class="grid min-w-0 grid-cols-2 gap-3">
          <WorkClassification v-model="fields" />
        </fieldset>
        <p v-if="failure" role="alert" class="text-error">{{ failure }}</p>
        <form v-if="declining" class="space-y-3" @submit.prevent="decide('declined')">
          <label class="block text-sm">Reason shown to the requester
            <textarea ref="reasonInput" v-model="reason" class="mt-2 block w-full border border-default p-2" required maxlength="1000" />
          </label>
          <UButton type="submit" label="Decline request" :loading="saving" :disabled="!reason.trim()" />
          <UButton color="neutral" variant="ghost" label="Cancel" :disabled="saving" @click="declining = false" />
        </form>
        <div v-else class="flex gap-2">
          <UButton label="Accept to backlog" :loading="saving" @click="decide('backlog')" />
          <UButton color="neutral" variant="outline" label="Decline" :disabled="saving" @click="decline" />
        </div>
      </section>
    </div>
    <WorkspaceEmptyState v-else icon="i-lucide-inbox" title="Inbox clear" description="New requests will appear here for triage." />
  </WorkspacePage>
</template>
