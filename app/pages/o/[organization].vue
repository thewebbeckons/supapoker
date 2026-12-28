<script setup lang="ts">
import {
  ORGANIZATION_ROLES,
  WORKSPACE_ROLES,
  type OrganizationRole,
  type WorkspaceRole,
} from "#shared/utils/planning";
import type { InviteWorkspace } from "#shared/types/planning";
import { canManageMember } from "~/components/organization/roles";
import { apiErrorMessage } from "~/utils/api-error";
definePageMeta({ middleware: ["registered-auth"], key: (r) => r.path });
const slug = String(useRoute().params.organization);
const api = `/api/organizations/${slug}` as const;
const { data: org, error, refresh, status } = await useFetch(api);
const { user } = useCurrentUser();
const toast = useToast();
const name = ref(org.value?.name ?? "");
watch(
  () => org.value?.name,
  (value) => {
    if (value) name.value = value;
  },
);
const confirmation = ref("");
const busy = ref(false);
const admin = computed(() => org.value && org.value.role !== "member");
const roles = computed(() => ORGANIZATION_ROLES.filter((r) => r !== "owner" || org.value?.role === "owner"));
const onlyOwner = computed(() => org.value?.members.filter((m) => m.role === "owner").length === 1);
const email = ref("");
const role = ref<OrganizationRole>("member");
const assignments = ref<Record<string, WorkspaceRole | "none">>({});
const input = ref<HTMLFormElement>();
type Invitation = { email: string; role: OrganizationRole; workspaces: InviteWorkspace[] };
async function run(action: () => Promise<void>, leave = false) {
  if (busy.value) return;
  busy.value = true;
  try {
    await action();
    await refreshNuxtData("workspaces");
    if (leave) await navigateTo("/w");
    else await refresh();
  } catch (e) {
    toast.add({ title: apiErrorMessage(e, "Couldn't save changes. Try again."), color: "error" });
  } finally {
    busy.value = false;
  }
}
function edit(i: Invitation) {
  email.value = i.email;
  role.value = i.role;
  assignments.value = Object.fromEntries(i.workspaces.map((w) => [w.workspaceId, w.role]));
  input.value?.querySelector("input")?.focus();
}
function send(i?: Invitation) {
  const workspaces: InviteWorkspace[] = org.value!.spaces.flatMap((s) => {
    const role = assignments.value[s.id];
    return role && role !== "none" ? [{ workspaceId: s.id, role }] : [];
  });
  return run(async () => {
    const result = await $fetch(`${api}/invites`, {
      method: "POST",
      body: i ?? { email: email.value, role: role.value, workspaces },
    });
    toast.add({
      title: result.sent ? "Invitation sent" : "Invitation saved, but the email wasn't sent.",
      color: result.sent ? "success" : "warning",
    });
    if (!i) {
      email.value = "";
      role.value = "member";
      assignments.value = {};
    }
  });
}
function revoke(id: string) {
  if (confirm("Revoke this invitation?"))
    return run(async () => {
      await $fetch(`${api}/invites/${id}`, { method: "DELETE" });
    });
}
function change(id: string, label: string, next?: OrganizationRole) {
  const self = id === user.value?.id;
  if (
    !next &&
    !confirm(
      self
        ? "Leave this organization and all its workspaces?"
        : `Remove ${label} from this organization and all its workspaces?`,
    )
  )
    return;
  if (next && self && !confirm(`Change your own role to ${next}? You may lose access to workspaces.`)) return;
  return run(async () => {
    const path = `${api}/members/${id}`;
    if (next) await $fetch(path, { method: "PATCH", body: { role: next } });
    else await $fetch(path, { method: "DELETE" });
  }, self && !next);
}
function rename() {
  return run(async () => {
    await $fetch(api, { method: "PATCH", body: { name: name.value } });
    name.value = name.value.trim();
  });
}
function destroy() {
  return run(async () => {
    await $fetch(api, { method: "DELETE", headers: { "x-confirm-name": encodeURIComponent(confirmation.value) } });
  }, true);
}
</script>
<template>
  <main class="mx-auto max-w-3xl px-4 py-10 text-sm wrap-anywhere">
    <UButton to="/w" label="Your workspaces" icon="i-lucide-arrow-left" variant="ghost" color="neutral" />
    <div v-if="error" class="py-6" role="alert">
      Couldn't load the organization.
      <UButton label="Try again" color="neutral" variant="outline" @click="refresh()" />
    </div>
    <p v-else-if="!org" role="status">Loading organization…</p>
    <div v-else class="divide-y divide-default" :aria-busy="busy || status === 'pending'">
      <section class="space-y-4 py-6">
        <h1 class="display text-3xl">{{ org.name }}</h1>
        <form v-if="admin" class="flex flex-wrap items-end gap-2" @submit.prevent="rename">
          <UFormField label="Organization name" class="grow"
            ><UInput class="w-full" v-model="name" maxlength="60" required
          /></UFormField>
          <UButton
            type="submit"
            label="Rename"
            variant="outline"
            color="neutral"
            :disabled="busy || name.trim() === org.name || name.trim().length < 2"
          />
        </form>
      </section>
      <section class="space-y-3 py-6">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-lg font-medium">Workspaces</h2>
          <UButton
            v-if="admin"
            :to="{ path: '/w', query: { organization: slug } }"
            label="New workspace"
            color="neutral"
            variant="outline"
          />
        </div>
        <p v-if="!org.spaces.length" class="text-muted">
          {{ admin ? "No workspaces yet." : "Ask an owner or admin for workspace access." }}
        </p>
        <NuxtLink v-for="s in org.spaces" :key="s.id" class="block py-1 hover:underline" :to="`/w/${s.slug}`">{{
          s.name
        }}</NuxtLink>
      </section>
      <section class="py-6">
        <h2 class="mb-3 text-lg font-medium">People</h2>
        <ul class="divide-y divide-default">
          <li v-for="m in org.members" :key="m.id" class="flex flex-wrap items-center gap-3 py-3">
            <UAvatar :alt="m.name" :src="m.avatar ?? undefined" />
            <div class="min-w-40 flex-1">
              <p class="font-medium">{{ m.name }}{{ m.id === user?.id ? " (you)" : "" }}</p>
              <p v-if="m.email" class="text-muted">{{ m.email }}</p>
              <p class="text-xs text-muted">
                Joined <time class="font-mono">{{ m.joinedAt.slice(0, 10) }}</time>
              </p>
              <p v-if="admin" class="mt-1 text-muted">
                {{
                  m.role !== "member"
                    ? "All workspaces"
                    : m.workspaces.map((w) => w.name + " (" + w.role + ")").join(", ") || "No workspace access"
                }}
              </p>
            </div>
            <template v-if="canManageMember(org.role, m.role) && !(onlyOwner && m.role === 'owner')">
              <USelect
                class="w-32"
                :aria-label="`Role for ${m.name}`"
                :model-value="m.role"
                :items="roles"
                :disabled="busy"
                @update:model-value="change(m.id, m.name, $event)"
              />
              <UButton
                v-if="m.id !== user?.id"
                variant="ghost"
                color="neutral"
                label="Remove"
                :aria-label="`Remove ${m.name}`"
                :disabled="busy"
                @click="change(m.id, m.name)"
              /> </template
            ><span v-else>{{ m.role }}</span>
          </li>
        </ul>
      </section>
      <section v-if="admin" class="space-y-4 py-6">
        <h2 class="text-lg font-medium">Invite people</h2>
        <p class="text-muted">
          Invitations expire in 14 days. Sending again updates the invitation for that address. Owners and admins
          manage every workspace.
        </p>
        <form ref="input" class="space-y-4" @submit.prevent="send()">
          <div class="flex flex-wrap gap-3">
            <UFormField class="grow" label="Email address"
              ><UInput v-model="email" class="w-full" required type="email" maxlength="254"
            /></UFormField>
            <UFormField label="Organization role"
              ><USelect class="w-40" v-model="role" :items="roles"
            /></UFormField>
          </div>
          <fieldset v-if="role === 'member' && org.spaces.length" class="space-y-2">
            <legend class="font-medium">Workspace access</legend>
            <div v-for="s in org.spaces" :key="s.id" class="flex items-center justify-between gap-3">
              <span>{{ s.name }}</span>
              <USelect
                :aria-label="`Access to ${s.name}`"
                class="w-36 shrink-0"
                :items="['none', ...WORKSPACE_ROLES]"
                :model-value="assignments[s.id] ?? 'none'"
                @update:model-value="assignments[s.id] = $event as WorkspaceRole | 'none'"
              />
            </div>
          </fieldset>
          <UButton type="submit" label="Send invitation" :loading="busy" />
        </form>
        <h3 class="font-medium">Pending invitations</h3>
        <p v-if="!org.invites.length" class="text-muted">No pending invitations.</p>
        <div
          v-for="i in org.invites"
          :key="i.id"
          class="flex flex-wrap items-center gap-2 border-t border-default pt-3"
        >
          <div class="grow">
            {{ i.email }} · {{ i.role }}
            <p class="text-xs text-muted">
              Expires <time class="font-mono">{{ i.expiresAt.slice(0, 10) }}</time>
            </p>
          </div>
          <template v-if="canManageMember(org.role, i.role)">
            <UButton label="Edit" color="neutral" variant="ghost" @click="edit(i)" />
            <UButton label="Resend" color="neutral" variant="outline" :disabled="busy" @click="send(i)" />
            <UButton label="Revoke" color="neutral" variant="ghost" :disabled="busy" @click="revoke(i.id)" />
          </template>
        </div>
      </section>
      <section class="space-y-4 py-6">
        <h2 class="text-lg font-medium">Danger zone</h2>
        <p v-if="org.role === 'owner' && onlyOwner" class="text-muted">
          Make someone else an owner before leaving or changing your role.
        </p>
        <UButton
          v-else-if="user"
          label="Leave organization"
          color="neutral"
          variant="outline"
          :disabled="busy"
          @click="change(user.id, user.name)"
        />
        <form v-if="org.role === 'owner'" class="space-y-3" @submit.prevent="destroy">
          <p>
            This permanently deletes all memberships, invitations and workspaces in this organization, including
            projects, work items, activity, poker tables and votes, sprints, reviews, dashboards and time entries.
            Accounts and GitHub repositories stay intact.
          </p>
          <UFormField :label="`Type ${org.name} to confirm deletion`"
            ><UInput class="w-full" v-model="confirmation" autocomplete="off"
          /></UFormField>
          <UButton
            label="Delete organization"
            type="submit"
            variant="outline"
            color="neutral"
            class="text-error"
            :disabled="busy || confirmation !== org.name"
          />
        </form>
      </section>
    </div>
  </main>
</template>
