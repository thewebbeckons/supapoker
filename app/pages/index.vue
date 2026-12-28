<script setup lang="ts">
import { slugify } from "#shared/utils/planning";

definePageMeta({ middleware: ["registered-auth"] });
useHead({ title: "Workspaces · SupaPoker" });

const { organizationName, isAdmin } = useCurrentUser();
const { data: workspaces, status, error, refresh } = useWorkspaces();

const creating = ref(false);
const name = ref("");
const prefix = ref("");
const prefixEdited = ref(false);
const saving = ref(false);
const saveError = ref("");
const loaded = computed(() => status.value === "success" || workspaces.value.length > 0);
const showForm = computed(() => isAdmin.value && loaded.value && (creating.value || !workspaces.value.length));
const validPrefix = computed(() => /^[a-z][a-z0-9]{1,5}$/i.test(prefix.value.trim()));

watch(name, (value) => {
  if (!prefixEdited.value) prefix.value = slugify(value).replace(/[^a-z]/g, "").slice(0, 3).toUpperCase();
});

async function create() {
  if (saving.value) return;
  saving.value = true;
  saveError.value = "";
  try {
    const workspace = await $fetch("/api/workspaces", { method: "POST", body: { name: name.value, itemPrefix: prefix.value } });
    await refresh();
    await navigateTo(`/w/${workspace.slug}`);
  } catch (cause) {
    saveError.value = apiErrorMessage(cause, "Couldn't create the workspace. Try again.");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="space-y-8 wrap-anywhere">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p v-if="organizationName" class="text-sm text-muted">{{ organizationName }}</p>
        <h1 class="display text-4xl text-highlighted">Workspaces</h1>
      </div>
      <UButton v-if="isAdmin && workspaces.length && !creating" label="New workspace" icon="i-lucide-plus" @click="creating = true" />
    </header>

    <div v-if="error" role="alert" class="text-sm">
      Couldn't load your workspaces.
      <UButton label="Try again" color="neutral" variant="outline" size="sm" @click="refresh()" />
    </div>
    <p v-else-if="!loaded" role="status" class="text-sm text-muted">Loading workspaces…</p>

    <form v-if="showForm" class="space-y-5 border border-default bg-muted p-6" @submit.prevent="create">
      <div class="space-y-1">
        <h2 class="text-lg font-medium text-highlighted">{{ workspaces.length ? "New workspace" : "Create your first workspace" }}</h2>
        <p class="text-sm text-muted">One workspace per team. Each has its own requests, backlog, poker table, and sprint board.</p>
      </div>
      <UAlert v-if="saveError" color="error" variant="subtle" :description="saveError" role="alert" />
      <div class="flex flex-wrap gap-4">
        <UFormField label="Name" class="min-w-48 flex-1">
          <UInput v-model="name" class="w-full" required maxlength="60" placeholder="Operations" autofocus />
        </UFormField>
        <UFormField label="Item prefix" :help="`Items look like ${prefix.toUpperCase() || 'OPS'}-1.`" class="w-32">
          <UInput v-model="prefix" class="w-full font-mono" :ui="{ base: 'uppercase' }" required maxlength="6" @input="prefixEdited = true" />
        </UFormField>
      </div>
      <div class="flex gap-2">
        <UButton type="submit" label="Create workspace" :loading="saving" :disabled="name.trim().length < 2 || !validPrefix" />
        <UButton v-if="workspaces.length" label="Cancel" color="neutral" variant="ghost" @click="creating = false" />
      </div>
    </form>

    <ul v-if="workspaces.length" class="divide-y divide-default border-y border-default">
      <li v-for="workspace in workspaces" :key="workspace.id">
        <NuxtLink
          :to="workspace.role === 'requester' ? `/w/${workspace.slug}/request` : `/w/${workspace.slug}`"
          class="group flex items-center gap-4 px-2 py-4 transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary"
        >
          <span class="w-16 shrink-0 font-mono text-sm text-muted">{{ workspace.itemPrefix }}</span>
          <span class="min-w-0 flex-1 font-medium text-highlighted">{{ workspace.name }}</span>
          <UIcon name="i-lucide-arrow-right" class="size-4 shrink-0 text-dimmed transition-colors group-hover:text-highlighted" aria-hidden="true" />
        </NuxtLink>
      </li>
    </ul>
    <p v-else-if="loaded && !error && !isAdmin" class="text-sm text-muted">
      You don't have access to a workspace yet. Ask an admin to add you to one.
    </p>
  </div>
</template>
