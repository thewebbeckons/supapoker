<script setup lang="ts">
import { WORKSPACE_ROLES, type WorkspaceRole } from "#shared/utils/planning";
import { canManageMember } from "~/components/workspace/roles";
import { apiErrorMessage } from "~/utils/api-error";

definePageMeta({ layout: "workspace", middleware: ["registered-auth"], key: route => route.path });
const { workspace, can, refresh, api } = useWorkspace();
const { user } = useCurrentUser();
const { data: members, status, error, refresh: reload } = useWorkspaceMembers();
const name = ref(workspace.value?.name ?? "");
const confirmation = ref("");
const busy = ref(false);
const toast = useToast();
const lastOwner = computed(() => members.value.filter(m => m.role === "owner").length === 1);
const roles = computed(() => WORKSPACE_ROLES.filter(r => r !== "owner" || can("owner")));
const endpoint = api("").slice(0, -1);

async function change(action: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  try {
    await action();
  } catch (cause) {
    toast.add({ title: apiErrorMessage(cause, "Couldn't save the change. Try again."), color: "error" });
  } finally {
    busy.value = false;
  }
}

function rename() {
  return change(async () => {
    await $fetch(endpoint, { method: "PATCH", body: { name: name.value } });
    await refresh();
    name.value = workspace.value?.name ?? "";
    toast.add({ title: "Workspace renamed" });
  });
}

function setRole(id: string, role: WorkspaceRole) {
  if (id === user.value?.id && !confirm(`Change your own role to ${role}? You may lose access to settings.`)) return;
  return change(async () => {
    await $fetch(api(`members/${id}`), { method: "PATCH", body: { role } });
    await Promise.all([reload(), refresh()]);
  });
}

function remove(id: string, label: string) {
  const leaving = id === user.value?.id;
  if (!confirm(leaving ? "Leave this workspace? You'll need an invite to return." : `Remove ${label} from this workspace?`)) return;
  return change(async () => {
    await $fetch(api(`members/${id}`), { method: "DELETE" });
    if (leaving) await exitWorkspace();
    else await reload();
  });
}

async function exitWorkspace() {
  await navigateTo("/w");
  await refresh();
}

function deleteWorkspace() {
  return change(async () => {
    await $fetch(endpoint, { method: "DELETE", body: { name: confirmation.value } });
    await exitWorkspace();
  });
}
</script>

<template>
  <WorkspacePage id="settings" title="Workspace settings">
    <div v-if="workspace" class="mx-auto w-full max-w-3xl divide-y divide-default text-sm">
      <section class="space-y-4 pb-6">
        <h2 class="text-lg font-medium text-highlighted">General</h2>
        <form v-if="can('admin')" class="flex flex-wrap items-end gap-2" @submit.prevent="rename">
          <UFormField label="Workspace name" class="min-w-0 grow">
            <UInput v-model="name" class="w-full" maxlength="60" required />
          </UFormField>
          <UButton type="submit" label="Save name" variant="outline" color="neutral" :disabled="busy || name.trim().length < 2 || name.trim() === workspace.name" />
        </form>
        <p v-else class="wrap-anywhere">{{ workspace.name }}</p>
        <p class="wrap-anywhere text-muted">The slug <code>{{ workspace.slug }}</code> and item prefix <code>{{ workspace.itemPrefix }}</code> stay fixed because links and branch names depend on them.</p>
      </section>
      <section class="space-y-3 py-6">
        <h2 class="text-lg font-medium text-highlighted">Members</h2>
        <div v-if="error" role="alert">
          Couldn't load members.
          <UButton label="Try again" variant="ghost" color="neutral" @click="reload()" />
        </div>
        <p v-else-if="status === 'pending'" role="status">Loading members…</p>
        <p v-else-if="!members.length">No members found.</p>
        <ul v-else class="divide-y divide-default">
          <li v-for="member in members" :key="member.id" class="flex flex-wrap items-center gap-3 py-3">
            <UAvatar :src="member.avatar ?? undefined" :alt="member.name" />
            <div class="min-w-32 flex-1">
              <p class="wrap-anywhere font-medium">{{ member.name }}{{ member.id === user?.id ? " (you)" : "" }}</p>
              <p class="text-xs text-muted">Joined <time class="font-mono">{{ member.joinedAt.slice(0, 10) }}</time></p>
            </div>
            <template v-if="canManageMember(workspace.role, member.role) && !(lastOwner && member.role === 'owner')">
              <USelect :model-value="member.role" :items="roles" :aria-label="`Role for ${member.name}`" :disabled="busy" class="w-32" @update:model-value="setRole(member.id, $event)" />
              <UButton v-if="member.id !== user?.id" color="neutral" variant="ghost" label="Remove" :aria-label="`Remove ${member.name}`" :disabled="busy" @click="remove(member.id, member.name)" />
            </template>
            <span v-else class="capitalize">{{ member.role }}</span>
          </li>
        </ul>
      </section>
      <template v-if="can('admin')">
        <WorkspaceInvites />
        <section class="space-y-4 py-6">
          <h2 class="text-lg font-medium text-highlighted">GitHub</h2>
          <ReviewGithubSettings />
        </section>
      </template>
      <section class="space-y-4 py-6">
        <h2 class="text-lg font-medium text-highlighted">Danger zone</h2>
        <p v-if="can('owner') && lastOwner" class="text-muted">Make another member an owner before leaving or changing your role.</p>
        <UButton v-else-if="user" color="neutral" variant="outline" label="Leave workspace" :disabled="busy" @click="remove(user.id, user.name)" />
        <form v-if="can('owner')" class="space-y-3" @submit.prevent="deleteWorkspace">
          <p class="text-muted">Deleting this workspace permanently removes memberships, invites, projects, requests, items, sprints, activity, time entries, dashboards and review data. Poker rooms and GitHub repositories stay intact.</p>
          <UFormField :label="`Type ${workspace.name} to confirm deletion`" class="wrap-anywhere">
            <UInput v-model="confirmation" class="w-full" autocomplete="off" required />
          </UFormField>
          <UButton label="Delete workspace" type="submit" color="neutral" variant="outline" class="text-error" :disabled="busy || confirmation !== workspace.name" />
        </form>
      </section>
    </div>
  </WorkspacePage>
</template>
