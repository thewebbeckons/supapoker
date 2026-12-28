<script setup lang="ts">
import { slugify } from "#shared/utils/planning";
import type { Workspace } from "#shared/types/planning";
import { apiErrorMessage } from "~/utils/api-error";

definePageMeta({ middleware: ["registered-auth"] });
useHead({ title: "Workspaces · SupaPoker" });

const route = useRoute();
const toast = useToast();
const { data: workspaces, status, error, refresh } = await useWorkspaces();

const name = ref("");
const prefix = ref("");
const prefixEdited = ref(false);
const isCreating = ref(false);
const showForm = computed(() => route.query.new === "1" || (status.value === "success" && !workspaces.value.length));

watch(name, (value) => {
  if (!prefixEdited.value) prefix.value = slugify(value).replace(/[^a-z]/g, "").slice(0, 3).toUpperCase();
});

const canCreate = computed(() => name.value.trim().length >= 2 && /^[A-Z][A-Z0-9]{1,5}$/i.test(prefix.value.trim()));

async function createWorkspace() {
  if (!canCreate.value || isCreating.value) return;
  isCreating.value = true;
  try {
    const workspace = await $fetch<Workspace>("/api/workspaces", {
      method: "POST",
      body: { name: name.value, itemPrefix: prefix.value },
    });
    await refresh();
    await navigateTo(`/w/${workspace.slug}`);
  } catch (cause) {
    toast.add({ title: "Workspace not created", description: apiErrorMessage(cause, "Try again in a moment."), color: "error" });
  } finally {
    isCreating.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-xl space-y-8 px-4 py-16">
    <div class="space-y-3">
      <h1 class="display text-4xl text-highlighted">{{ showForm ? "Set up a workspace" : "Your workspaces" }}</h1>
      <p class="text-muted text-pretty">
        A workspace holds your team's requests, backlog, sprints, projects, and time.
      </p>
    </div>

    <div v-if="error" class="space-y-3" role="alert">
      <p class="text-muted">We couldn't load your workspaces.</p>
      <UButton label="Try again" color="neutral" variant="outline" @click="() => refresh()" />
    </div>

    <form v-else-if="showForm" class="space-y-5" @submit.prevent="createWorkspace">
      <UFormField label="Name" required>
        <UInput v-model="name" class="w-full" size="lg" placeholder="Platform team" autofocus maxlength="60" />
      </UFormField>
      <UFormField label="Item prefix" required :help="`Items will be numbered ${(prefix || 'OPS').toUpperCase()}-1, ${(prefix || 'OPS').toUpperCase()}-2, and so on. Put the reference in a branch name to link its pull request.`">
        <UInput v-model="prefix" class="w-32 font-mono uppercase" size="lg" placeholder="OPS" maxlength="6" @input="prefixEdited = true" />
      </UFormField>
      <div class="flex gap-2">
        <UButton type="submit" size="lg" label="Create workspace" :loading="isCreating" :disabled="!canCreate" />
        <UButton v-if="workspaces.length" to="/w" size="lg" label="Cancel" color="neutral" variant="ghost" />
      </div>
    </form>

    <template v-else>
      <ul class="divide-y divide-default border border-default">
        <li v-for="workspace in workspaces" :key="workspace.id">
          <NuxtLink :to="`/w/${workspace.slug}`" class="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-elevated">
            <span class="font-mono text-xs text-signal-400">{{ workspace.itemPrefix }}</span>
            <span class="font-medium text-highlighted">{{ workspace.name }}</span>
            <UIcon name="i-lucide-arrow-right" class="ms-auto size-4 text-dimmed" aria-hidden="true" />
          </NuxtLink>
        </li>
      </ul>
      <UButton to="/w?new=1" label="New workspace" icon="i-lucide-plus" color="neutral" variant="outline" />
    </template>
  </div>
</template>
