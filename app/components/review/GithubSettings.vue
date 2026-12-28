<script setup lang="ts">
const { workspace, api, slug } = useWorkspace();
const { data, error, refresh, status } = useFetch<{ configured: boolean; lastDelivery: string | null }>(() => api("github"));
const url = computed(() => location.origin + "/api/webhooks/github/" + workspace.value?.id);
const secret = ref("");
const busy = ref(false);
const toast = useToast();
watch(slug, () => { secret.value = ""; });
async function generate() {
  if ((secret.value || data.value?.configured) && !confirm("Replace the secret? Existing webhooks will stop working until you update them.")) return;
  busy.value = true;
  const current = slug.value;
  try {
    const result = await $fetch<{ secret: string }>(api("github"), { method: "POST" });
    if (current === slug.value) secret.value = result.secret;
    await refresh();
  } catch (cause) {
    toast.add({ title: apiErrorMessage(cause, "Could not generate a secret."), color: "error" });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="min-w-0 space-y-3 text-sm">
    <h2 class="text-base font-medium">GitHub webhooks</h2>
    <p v-if="error" role="alert">Could not load webhook settings.</p>
    <p v-else-if="!data" role="status">Loading webhook settings…</p>
    <template v-if="data || secret">
      <ol class="list-decimal space-y-1 pl-5 text-muted">
        <li>In your GitHub repository or organization, open Settings → Webhooks → Add webhook.</li>
        <li>Paste the payload URL and secret below. Choose <code>application/json</code> and leave SSL verification enabled.</li>
        <li>Choose “Let me select individual events”. Clear “Pushes” and select “Pull requests”, “Pull request reviews” and “Check suites”.</li>
        <li>Keep “Active” checked and click “Add webhook”. Refresh below to confirm the ping.</li>
      </ol>
      <p>Payload URL</p>
      <AppCopyField label="payload URL" :value="url" />
      <template v-if="secret">
        <p role="status">Copy this secret now. You won’t be able to view it again.</p>
        <AppCopyField label="secret" :value="secret" />
        <UButton type="button" color="neutral" variant="ghost" @click="secret = ''">Hide secret</UButton>
      </template>
      <UButton type="button" color="neutral" variant="outline" :loading="busy" @click="generate">
        {{ data?.configured || secret ? "Rotate secret" : "Generate secret" }}
      </UButton>
    </template>
    <div class="flex flex-wrap items-center gap-2 text-muted">
      <span v-if="data">{{ data.lastDelivery ? "Last delivery " + new Date(data.lastDelivery).toLocaleString() : "No deliveries yet" }}</span>
      <UButton type="button" color="neutral" variant="ghost" :loading="status === 'pending'" @click="refresh()">Refresh</UButton>
    </div>
  </section>
</template>
