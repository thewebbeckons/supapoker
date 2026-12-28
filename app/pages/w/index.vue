<script setup lang="ts">
import { slugify } from "#shared/utils/planning";
import { apiErrorMessage } from "~/utils/api-error";
definePageMeta({ middleware: ["registered-auth"] });
useHead({ title: "Workspaces · SupaPoker" });
const { data: orgs, error: orgError, refresh: reloadOrgs } = await useFetch("/api/organizations");
const { data: invites, error: inviteError, refresh: reloadInvites } = await useFetch("/api/invites");
const { data: spaces, error: spaceError, refresh: reloadSpaces } = await useWorkspaces();
const { user } = useCurrentUser();
const route = useRoute();
const target = ref(orgs.value?.find((o) => o.slug === route.query.organization && o.role !== "member"));
const creating = ref(false);
const name = ref("");
const prefix = ref("");
const edited = ref(false);
const busy = ref(false);
const error = ref("");
const setup = computed(() => creating.value || target.value || (!orgs.value?.length && !invites.value?.length));
watch(name, (value) => {
  if (!edited.value)
    prefix.value = slugify(value)
      .replace(/[^a-z]/g, "")
      .slice(0, 3)
      .toUpperCase();
});
async function refresh() {
  await Promise.all([reloadOrgs(), reloadSpaces(), reloadInvites()]);
}
async function run(fn: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await fn();
  } catch (e) {
    error.value = apiErrorMessage(e, "Couldn’t save your changes. Try again.");
  } finally {
    busy.value = false;
  }
}
function respond(id: string, accept: boolean) {
  return run(async () => {
    await $fetch(`/api/invites/${id}`, { method: "POST", body: { accept } });
    await refresh();
  });
}
function create() {
  return run(async () => {
    if (target.value) {
      const space = await $fetch(`/api/organizations/${target.value.slug}/workspaces`, {
        method: "POST",
        body: { name: name.value, itemPrefix: prefix.value },
      });
      await reloadSpaces();
      await navigateTo(`/w/${space.slug}`);
    } else {
      target.value = await $fetch("/api/organizations", { method: "POST", body: { name: name.value } });
      name.value = "";
      await reloadOrgs();
    }
  });
}
</script>
<template>
  <main class="mx-auto max-w-2xl space-y-8 px-4 py-16 wrap-anywhere">
    <div v-if="orgError || spaceError || inviteError" role="alert">
      Couldn't load your workspaces.
      <UButton label="Try again" color="neutral" variant="outline" @click="refresh" />
    </div>
    <template v-else>
      <section v-if="invites?.length" class="space-y-3">
        <h2 class="text-xl font-medium">Invitations</h2>
        <div
          v-for="i in invites"
          :key="i.id"
          class="flex flex-wrap items-center gap-2 border-b border-default py-3"
        >
          <span class="grow">{{ i.name }} · {{ i.role }}</span>
          <UButton
            v-for="accept in [true, false]"
            :key="String(accept)"
            :label="accept ? 'Accept' : 'Decline'"
            :disabled="busy"
            color="neutral"
            :variant="accept ? 'outline' : 'ghost'"
            @click="respond(i.id, accept)"
          />
        </div>
      </section>
      <p v-if="user && !user.emailVerified" class="text-muted">Verify your email to see invitations.</p>
      <p v-if="error" role="alert" class="text-error">{{ error }}</p>
      <form v-if="setup" class="space-y-5" @submit.prevent="create">
        <h1 class="display text-3xl">{{ target ? "Create a workspace" : "Name your organization" }}</h1>
        <p class="text-muted">
          {{
            target
              ? `This workspace belongs to ${target.name}.`
              : "An organization brings people and workspaces together. Next, you’ll create your first workspace."
          }}
        </p>
        <UFormField :label="target ? 'Workspace name' : 'Organization name'"
          ><UInput v-model="name" class="w-full" required maxlength="60" autofocus
        /></UFormField>
        <UFormField
          v-if="target"
          label="Item prefix"
          :help="`Use 2–6 letters or numbers, starting with a letter. Items will look like ${prefix.toUpperCase() || 'OPS'}-1.`"
          ><UInput v-model="prefix" maxlength="6" required class="uppercase" @input="edited = true"
        /></UFormField>
        <div class="flex gap-2">
          <UButton
            type="submit"
            :label="target ? 'Create workspace' : 'Create organization'"
            :loading="busy"
            :disabled="name.trim().length < 2 || (!!target && !/^[a-z][a-z0-9]{1,5}$/i.test(prefix))"
          />
          <UButton
            v-if="orgs?.length || invites?.length"
            color="neutral"
            variant="ghost"
            label="Cancel"
            @click="
              target = undefined;
              creating = false;
              name = '';
              edited = false;
              prefix = '';
            "
          />
        </div>
      </form>
      <template v-else>
        <h1 class="display text-3xl">Your workspaces</h1>
        <section v-for="org in orgs" :key="org.id" class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-lg font-medium">
              <NuxtLink class="hover:underline" :to="`/o/${org.slug}`">{{ org.name }}</NuxtLink>
            </h2>
            <UButton
              v-if="org.role !== 'member'"
              label="New workspace"
              color="neutral"
              variant="outline"
              @click="target = org"
            />
          </div>
          <NuxtLink
            v-for="space in spaces.filter((s) => s.organization.id === org.id)"
            :key="space.id"
            :to="`/w/${space.slug}`"
            class="flex gap-3 border-t border-default py-3 hover:bg-elevated"
            ><span class="font-mono text-muted">{{ space.itemPrefix }}</span
            >{{ space.name }}</NuxtLink
          >
          <p v-if="!spaces.some((s) => s.organization.id === org.id)" class="text-muted">
            {{
              org.role === "member"
                ? "Ask an organization owner or admin for workspace access."
                : "Create a workspace to start planning."
            }}
          </p>
        </section>
        <UButton label="New organization" @click="creating = true" />
      </template>
    </template>
  </main>
</template>
