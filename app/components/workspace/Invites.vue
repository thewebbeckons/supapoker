<script setup lang="ts">
import { WORKSPACE_ROLES, type WorkspaceRole } from "#shared/utils/planning";
import { canInvite } from "./roles";
import { apiErrorMessage } from "~/utils/api-error";

interface Invite { id: string; creator: string; role: WorkspaceRole; expiresAt: string }
const { api, slug } = useWorkspace();
const role = ref<WorkspaceRole>("member");
const link = ref<{ id: string; url: string }>();
const busy = ref(false);
const toast = useToast();
const { data, status, error, refresh } = useAsyncData(
  () => `workspace-invites-${slug.value}`,
  () => $fetch<Invite[]>(api("invites")),
);

async function update(id?: string) {
  if (busy.value || (id && !confirm("Revoke this link? Existing members will keep their access."))) return;
  busy.value = true;
  try {
    if (id) {
      await $fetch(api(`invites/${id}`), { method: "DELETE" });
      if (link.value?.id === id) link.value = undefined;
    } else {
      const result = await $fetch<{ id: string; token: string }>(api("invites"), { method: "POST", body: { role: role.value } });
      link.value = { id: result.id, url: `${location.origin}/invite/${result.token}` };
    }
    await refresh();
  } catch (cause) {
    toast.add({ title: apiErrorMessage(cause, "Couldn't update invites. Try again."), color: "error" });
  } finally {
    busy.value = false;
  }
}

async function copy() {
  try {
    await navigator.clipboard.writeText(link.value!.url);
    toast.add({ title: "Invite link copied" });
  } catch {
    toast.add({ title: "Select and copy the link manually.", color: "error" });
  }
}
</script>

<template>
  <section class="space-y-4 py-6">
    <h2 class="text-lg font-medium text-highlighted">Invites</h2>
    <p class="text-muted">Anyone with the link can join with this role. Several people can use it until you revoke it or it expires in seven days.</p>
    <div class="flex flex-wrap items-end gap-2">
      <UFormField label="Invite role">
        <USelect v-model="role" :items="WORKSPACE_ROLES.filter(canInvite)" class="w-36" />
      </UFormField>
      <UButton label="Create link" :disabled="busy" @click="update()" />
    </div>
    <div v-if="link" class="space-y-2 ph-no-capture" role="status">
      <p>Copy this link now. It won't be shown again.</p>
      <div class="flex flex-wrap gap-2">
        <UInput :model-value="link.url" readonly aria-label="Invite link" class="min-w-0 grow" />
        <UButton color="neutral" variant="outline" label="Copy" @click="copy" />
        <UButton color="neutral" variant="ghost" label="Dismiss" @click="link = undefined" />
      </div>
    </div>
    <div v-if="error" role="alert">
      Couldn't load invites.
      <UButton label="Try again" color="neutral" variant="ghost" @click="refresh()" />
    </div>
    <p v-else-if="status === 'pending'" role="status">Loading invites…</p>
    <p v-else-if="!data?.length" class="text-muted">No active invites.</p>
    <ul v-else class="divide-y divide-default">
      <li v-for="invite in data" :key="invite.id" class="flex items-center gap-3 py-3">
        <div class="min-w-0 flex-1 wrap-anywhere">
          <span class="font-medium capitalize">{{ invite.role }}</span> · Created by {{ invite.creator }}
          <p class="text-xs text-muted">Expires <time class="font-mono">{{ new Date(invite.expiresAt).toLocaleString() }}</time></p>
        </div>
        <UButton color="neutral" variant="outline" label="Revoke" :disabled="busy" @click="update(invite.id)" />
      </li>
    </ul>
  </section>
</template>
