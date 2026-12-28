<script setup lang="ts">
import { WORKSPACE_ROLES, type WorkspaceRole } from "#shared/utils/planning";

import { apiErrorMessage } from "~/utils/api-error";

definePageMeta({ layout: "workspace", middleware: ["registered-auth"], key: (route) => route.path });
const { workspace, can, refresh, api } = useWorkspace();

const { data: members, status, error, refresh: reload } = useWorkspaceMembers();
const name = ref(workspace.value?.name ?? "");
const confirmation = ref("");
const busy = ref(false);
const toast = useToast();
const { user } = useCurrentUser();
const roles = [...WORKSPACE_ROLES];
const {
  data: org,
  error: orgError,
  refresh: reloadOrg,
} = useFetch(`/api/organizations/${workspace.value!.organization.slug}`);
const candidates = computed(
  () =>
    org.value?.members
      .filter((p) => p.role === "member" && !members.value.some((m) => m.id === p.id))
      .map((p) => ({ label: p.name, value: p.id })) ?? [],
);
const selected = ref<string>();
const newRole = ref<WorkspaceRole>("member");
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
  return change(async () => {
    await $fetch(api(`members/${id}`), { method: "PATCH", body: { role } });
    selected.value = undefined;
    await Promise.all([reload(), refresh()]);
  });
}

function remove(id: string, label: string) {
  if (!confirm(`Remove ${label} from this workspace?`)) return;
  return change(async () => {
    await $fetch(api(`members/${id}`), { method: "DELETE" });
    if (id === user.value?.id) await exitWorkspace();
    else await reload();
  });
}

async function exitWorkspace() {
  await navigateTo("/w");
  await refresh();
}

function deleteWorkspace() {
  return change(async () => {
    await $fetch(endpoint, {
      method: "DELETE",
      headers: { "x-confirm-name": encodeURIComponent(confirmation.value) },
    });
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
          <UButton
            type="submit"
            label="Save name"
            variant="outline"
            color="neutral"
            :disabled="busy || name.trim().length < 2 || name.trim() === workspace.name"
          />
        </form>
        <p v-else class="wrap-anywhere">{{ workspace.name }}</p>
        <p class="wrap-anywhere text-muted">
          The slug <code>{{ workspace.slug }}</code> and item prefix <code>{{ workspace.itemPrefix }}</code> stay
          fixed because links and branch names depend on them.
        </p>
      </section>
      <section class="space-y-3 py-6">
        <h2 class="text-lg font-medium text-highlighted">Members</h2>
        <div v-if="orgError" role="alert">
          Couldn’t load organization access.
          <UButton color="neutral" variant="ghost" label="Retry" @click="reloadOrg()" />
        </div>
        <form
          v-if="can('admin') && candidates.length"
          class="flex flex-wrap items-end gap-2"
          @submit.prevent="selected && setRole(selected, newRole)"
        >
          <UFormField label="Organization member"
            ><USelect v-model="selected" :items="candidates" placeholder="Choose a person" class="w-48"
          /></UFormField>
          <UFormField label="Workspace role"><USelect v-model="newRole" :items="roles" class="w-32" /></UFormField>
          <UButton type="submit" label="Add member" :disabled="busy || !selected" />
        </form>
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
              <p class="wrap-anywhere font-medium">{{ member.name }}</p>
              <p class="text-xs text-muted">
                Joined <time class="font-mono">{{ member.joinedAt.slice(0, 10) }}</time>
              </p>
            </div>
            <template v-if="can('admin') && org?.members.some((p) => p.id === member.id && p.role === 'member')">
              <USelect
                :model-value="member.role"
                :items="roles"
                :aria-label="`Role for ${member.name}`"
                :disabled="busy"
                class="w-32"
                @update:model-value="setRole(member.id, $event)"
              />
              <UButton
                color="neutral"
                variant="ghost"
                label="Remove"
                :aria-label="`Remove ${member.name}`"
                :disabled="busy"
                @click="remove(member.id, member.name)"
              />
            </template>
            <span v-else class="capitalize">{{
              org?.members.some((p) => p.id === member.id && p.role !== "member")
                ? "Organization admin"
                : member.role
            }}</span>
          </li>
        </ul>
      </section>
      <template v-if="can('admin')">
        <section class="space-y-4 py-6">
          <h2 class="text-lg font-medium text-highlighted">GitHub</h2>
          <ReviewGithubSettings />
        </section>
      </template>
      <section v-if="can('admin')" class="space-y-4 py-6">
        <h2 class="text-lg font-medium text-highlighted">Danger zone</h2>
        <form class="space-y-3" @submit.prevent="deleteWorkspace">
          <p class="text-muted">
            Deleting this workspace permanently removes workspace access, the poker table and its votes, projects,
            requests, items, sprints, activity, time entries, dashboards and review data. Organization memberships
            and GitHub repositories stay intact.
          </p>
          <UFormField :label="`Type ${workspace.name} to confirm deletion`" class="wrap-anywhere">
            <UInput v-model="confirmation" class="w-full" autocomplete="off" required />
          </UFormField>
          <UButton
            label="Delete workspace"
            type="submit"
            color="neutral"
            variant="outline"
            class="text-error"
            :disabled="busy || confirmation !== workspace.name"
          />
        </form>
      </section>
    </div>
  </WorkspacePage>
</template>
