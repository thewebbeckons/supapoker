<script setup lang="ts">
import type { Account, Invite, InviteWorkspace } from "#shared/types/planning";
import { ACCOUNT_ROLES, WORKSPACE_ROLE_LABELS, WORKSPACE_ROLES, type AccountRole, type WorkspaceRole } from "#shared/utils/planning";

definePageMeta({ middleware: ["registered-auth", "admin"] });
useHead({ title: "People · SupaPoker" });

const NO_ACCESS = "none";
const toast = useToast();
const { user, organizationName, refresh: refreshSession } = useCurrentUser();
const { data: workspaces } = useWorkspaces();
const { data, error, refresh } = useFetch<{ people: Account[]; invites: Invite[] }>("/api/people");

const busy = ref(false);
const name = ref(organizationName.value ?? "");
const email = ref("");
const role = ref<AccountRole>("member");
const access = ref<Record<string, WorkspaceRole>>({});
/** The last link made. Tokens aren't stored, so it can't be shown again. */
const link = ref<{ title: string; description: string; url: string } | null>(null);
const linkPanel = useTemplateRef<HTMLElement>("linkPanel");

const roleItems = ACCOUNT_ROLES.map(value => ({ label: value === "admin" ? "Admin" : "Member", value }));
const accessItems = [
  { label: "No access", value: NO_ACCESS },
  ...WORKSPACE_ROLES.map(value => ({ label: WORKSPACE_ROLE_LABELS[value], value })),
];
const accessList = computed<InviteWorkspace[]>(() =>
  Object.entries(access.value).map(([workspaceId, workspaceRole]) => ({ workspaceId, role: workspaceRole })));

async function run(action: () => Promise<unknown>) {
  if (busy.value) return;
  busy.value = true;
  try {
    await action();
  } catch (cause) {
    toast.add({ title: apiErrorMessage(cause, "Couldn't save that. Try again."), color: "error" });
  } finally {
    busy.value = false;
  }
}

async function showLink(value: NonNullable<typeof link.value>) {
  link.value = value;
  await nextTick();
  linkPanel.value?.focus();
}

function setAccess(workspaceId: string, value: string) {
  const { [workspaceId]: _removed, ...rest } = access.value;
  access.value = value === NO_ACCESS ? rest : { ...rest, [workspaceId]: value as WorkspaceRole };
}

function invite(body: { email: string; role: AccountRole; workspaces: InviteWorkspace[] }) {
  return run(async () => {
    const { token } = await $fetch("/api/invites", { method: "POST", body });
    email.value = "";
    role.value = "member";
    access.value = {};
    await refresh();
    await showLink({
      title: `Invite link for ${body.email}`,
      description: "Send this to them yourself. It works once, for 14 days, and won't be shown again.",
      url: `${location.origin}/invite#${token}`,
    });
  });
}

function revoke(entry: Invite) {
  if (!confirm(`Cancel the invite for ${entry.email}? Their link will stop working.`)) return;
  return run(async () => {
    await $fetch(`/api/invites/${entry.id}`, { method: "DELETE" });
    link.value = null;
    await refresh();
  });
}

function resetPassword(person: Account) {
  return run(async () => {
    const { token } = await $fetch<{ token: string }>(`/api/people/${person.id}/reset-link`, { method: "POST" });
    await showLink({
      title: `Password reset link for ${person.name}`,
      description: "Send this to them yourself. It works once, for 24 hours, and won't be shown again.",
      url: `${location.origin}/reset-password#${token}`,
    });
  });
}

function change(person: Account, body: { role: AccountRole } | { active: boolean }) {
  if ("active" in body && !body.active && !confirm(`Turn off ${person.name}'s account? They'll be logged out and lose access. Their work and time stay.`)) return;
  if ("role" in body && person.id === user.value?.id && !confirm("Stop being an admin? You'll need another admin to undo this.")) return;
  return run(async () => {
    await $fetch(`/api/people/${person.id}`, { method: "PATCH", body });
    if (person.id === user.value?.id) {
      await refreshSession();
      await navigateTo("/");
      return;
    }
    await refresh();
  });
}

function rename() {
  return run(async () => {
    await $fetch("/api/settings", { method: "PATCH", body: { organizationName: name.value } });
    await refreshSession();
    name.value = organizationName.value ?? "";
    toast.add({ title: "Organization name saved", color: "success" });
  });
}

function accessSummary(person: Account) {
  if (person.role === "admin") return "Admin of every workspace";
  return person.workspaces.map(entry => `${entry.name} (${WORKSPACE_ROLE_LABELS[entry.role].toLowerCase()})`).join(", ") || "No workspace access";
}

function personMenu(person: Account) {
  return person.active
    ? [
        { label: "Make a password reset link", icon: "i-lucide-key-round", onSelect: () => { void resetPassword(person); } },
        ...(person.id === user.value?.id
          ? []
          : [{ label: "Turn off account", icon: "i-lucide-user-x", color: "error" as const, onSelect: () => { void change(person, { active: false }); } }]),
      ]
    : [{ label: "Turn account back on", icon: "i-lucide-user-check", onSelect: () => { void change(person, { active: true }); } }];
}
</script>

<template>
  <div class="space-y-10 text-sm wrap-anywhere">
    <h1 class="display text-4xl text-highlighted">People</h1>

    <section
      v-if="link"
      ref="linkPanel"
      tabindex="-1"
      aria-live="polite"
      class="space-y-3 border border-primary bg-muted p-5 focus:outline-none"
    >
      <div class="flex items-start justify-between gap-4">
        <div>
          <h2 class="font-medium text-highlighted">{{ link.title }}</h2>
          <p class="mt-1 text-muted">{{ link.description }}</p>
        </div>
        <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" aria-label="Hide link" @click="link = null" />
      </div>
      <AppCopyField label="link" :value="link.url" />
    </section>

    <form
      class="space-y-5 border border-default bg-muted p-6"
      @submit.prevent="invite({ email, role, workspaces: role === 'member' ? accessList : [] })"
    >
      <h2 class="text-lg font-medium text-highlighted">Invite someone</h2>
      <div class="flex flex-wrap gap-4">
        <UFormField label="Email" class="min-w-48 flex-1">
          <UInput v-model="email" type="email" required maxlength="254" class="w-full" autocomplete="off" />
        </UFormField>
        <UFormField label="Role">
          <USelect v-model="role" :items="roleItems" class="w-32" />
        </UFormField>
      </div>
      <p v-if="role === 'admin'" class="text-muted">Admins manage people and every workspace.</p>
      <fieldset v-else-if="workspaces.length">
        <legend class="mb-2 font-medium text-default">Workspace access</legend>
        <div class="divide-y divide-default border-y border-default">
          <div v-for="workspace in workspaces" :key="workspace.id" class="flex items-center justify-between gap-4 py-2">
            <span>{{ workspace.name }}</span>
            <USelect
              :model-value="access[workspace.id] ?? NO_ACCESS"
              :items="accessItems"
              :aria-label="`Access to ${workspace.name}`"
              class="w-36 shrink-0"
              @update:model-value="setAccess(workspace.id, $event)"
            />
          </div>
        </div>
        <p class="mt-2 text-muted">Requesters can send requests and follow their own. Members do the work. Workspace admins also manage settings.</p>
      </fieldset>
      <UButton type="submit" label="Create invite link" :disabled="busy" />
    </form>

    <div v-if="error" role="alert">
      Couldn't load the people list.
      <UButton label="Try again" color="neutral" variant="outline" size="sm" @click="refresh()" />
    </div>
    <p v-else-if="!data" role="status" class="text-muted">Loading people…</p>
    <template v-else>
      <section v-if="data.invites.length">
        <h2 class="mb-3 text-lg font-medium text-highlighted">Waiting to join</h2>
        <ul class="divide-y divide-default border-y border-default">
          <li v-for="entry in data.invites" :key="entry.id" class="flex flex-wrap items-center gap-2 py-3">
            <div class="min-w-48 flex-1">
              <p class="font-medium text-default">{{ entry.email }}</p>
              <p class="text-muted">
                <span class="capitalize">{{ entry.role }}</span>, link expires <time class="font-mono text-xs">{{ entry.expiresAt.slice(0, 10) }}</time>
              </p>
            </div>
            <UButton label="New link" color="neutral" variant="outline" size="sm" :disabled="busy" :aria-label="`New link for ${entry.email}`" @click="invite(entry)" />
            <UButton label="Cancel" color="neutral" variant="ghost" size="sm" :disabled="busy" :aria-label="`Cancel invite for ${entry.email}`" @click="revoke(entry)" />
          </li>
        </ul>
      </section>

      <section>
        <h2 class="mb-3 text-lg font-medium text-highlighted">Accounts</h2>
        <ul class="divide-y divide-default border-y border-default">
          <li v-for="person in data.people" :key="person.id" class="flex flex-wrap items-center gap-3 py-3">
            <UAvatar :src="person.avatar ?? undefined" :alt="person.name" :class="person.active ? '' : 'opacity-50'" />
            <div class="min-w-48 flex-1">
              <p class="font-medium" :class="person.active ? 'text-default' : 'text-muted'">
                {{ person.name }}<span v-if="person.id === user?.id" class="text-muted"> (you)</span>
              </p>
              <p class="text-muted">{{ person.email }}</p>
              <p class="text-xs text-muted">{{ person.active ? accessSummary(person) : "Account turned off" }}</p>
            </div>
            <USelect
              v-if="person.active"
              :model-value="person.role"
              :items="roleItems"
              :aria-label="`Role for ${person.name}`"
              :disabled="busy"
              class="w-28"
              @update:model-value="change(person, { role: $event })"
            />
            <UDropdownMenu :items="personMenu(person)" :content="{ align: 'end' }">
              <UButton icon="i-lucide-ellipsis" color="neutral" variant="ghost" :disabled="busy" :aria-label="`More for ${person.name}`" />
            </UDropdownMenu>
          </li>
        </ul>
        <p class="mt-3 text-muted">Change someone's workspace access in that workspace's settings.</p>
      </section>
    </template>

    <form class="space-y-3" @submit.prevent="rename">
      <h2 class="text-lg font-medium text-highlighted">Organization</h2>
      <div class="flex flex-wrap items-end gap-2">
        <UFormField label="Name" description="Shown on invites and above your workspaces." class="min-w-48 flex-1">
          <UInput v-model="name" class="w-full" maxlength="60" required />
        </UFormField>
        <UButton
          type="submit"
          label="Save name"
          color="neutral"
          variant="outline"
          :disabled="busy || name.trim().length < 2 || name.trim() === organizationName"
        />
      </div>
    </form>
  </div>
</template>
