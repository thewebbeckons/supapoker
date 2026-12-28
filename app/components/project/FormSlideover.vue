<script setup lang="ts">
import type { Project, ProjectLink, WorkspaceMember } from "#shared/types/planning";
import {
  PROJECT_HEALTH_DISPLAY,
  PROJECT_HEALTHS,
  PROJECT_KINDS,
  PROJECT_STATUS_DISPLAY,
  PROJECT_STATUSES,
  type ProjectHealth,
  type ProjectKind,
  type ProjectStatus,
} from "#shared/utils/planning";
import { apiErrorMessage } from "~/utils/api-error";

const UNASSIGNED = "__unassigned__";
const MAX_TAGS = 20;
const MAX_LINKS = 10;

const props = defineProps<{
  open: boolean;
  project?: Project | null;
  members: WorkspaceMember[];
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  "saved": [project: Project];
}>();

const { api } = useWorkspace();
const { refresh: refreshProjectOptions } = useProjectOptions();
const toast = useToast();

const isOpen = computed({
  get: () => props.open,
  set: value => emit("update:open", value),
});

const isEditing = computed(() => Boolean(props.project));

const name = ref("");
const kind = ref<ProjectKind>("project");
const description = ref("");
const status = ref<ProjectStatus>("planned");
const health = ref<ProjectHealth>("on_track");
const leadValue = ref<string>(UNASSIGNED);
const repoFullName = ref("");
const productionUrl = ref("");
const targetDate = ref("");
const techStack = ref<string[]>([]);
const infrastructure = ref<string[]>([]);
const links = ref<ProjectLink[]>([]);
const formError = ref<string | null>(null);
const isSubmitting = ref(false);

const kindItems = PROJECT_KINDS.map(value => ({
  value,
  label: value === "asset" ? "Asset" : "Project",
}));

const statusItems = PROJECT_STATUSES.map(value => ({
  value,
  label: PROJECT_STATUS_DISPLAY[value].label,
}));

const healthItems = PROJECT_HEALTHS.map(value => ({
  value,
  label: PROJECT_HEALTH_DISPLAY[value].label,
}));

const leadItems = computed(() => [
  { value: UNASSIGNED, label: "Unassigned" },
  ...props.members.map(member => ({
    value: member.id,
    label: member.name,
  })),
]);

function hydrateForm() {
  formError.value = null;
  const current = props.project;
  if (current) {
    name.value = current.name;
    kind.value = current.kind;
    description.value = current.description ?? "";
    status.value = current.status;
    health.value = current.health;
    leadValue.value = current.lead?.id ?? UNASSIGNED;
    repoFullName.value = current.repoFullName ?? "";
    productionUrl.value = current.productionUrl ?? "";
    targetDate.value = current.targetDate ?? "";
    techStack.value = [...current.techStack];
    infrastructure.value = [...current.infrastructure];
    links.value = current.links.map(item => ({ ...item }));
  } else {
    name.value = "";
    kind.value = "project";
    description.value = "";
    status.value = "active";
    health.value = "on_track";
    leadValue.value = UNASSIGNED;
    repoFullName.value = "";
    productionUrl.value = "";
    targetDate.value = "";
    techStack.value = [];
    infrastructure.value = [];
    links.value = [];
  }
}

watch(() => props.open, (opened) => {
  if (opened) hydrateForm();
});

watch(() => props.project?.id, () => {
  if (props.open) hydrateForm();
});

function addLink() {
  if (links.value.length >= MAX_LINKS) return;
  links.value.push({ label: "", url: "" });
}

function removeLink(index: number) {
  links.value.splice(index, 1);
}

const canSubmit = computed(() => name.value.trim().length > 0 && !isSubmitting.value);

async function submit() {
  if (!canSubmit.value) return;
  formError.value = null;

  const cleanedLinks = links.value
    .map(item => ({ label: item.label.trim(), url: item.url.trim() }))
    .filter(item => item.label || item.url);

  for (const link of cleanedLinks) {
    if (!link.label || !link.url) {
      formError.value = "Each link needs both a label and an http or https URL.";
      return;
    }
  }

  isSubmitting.value = true;
  try {
    const payload = {
      name: name.value.trim(),
      kind: kind.value,
      description: description.value.trim() || null,
      status: status.value,
      health: health.value,
      leadUserId: leadValue.value === UNASSIGNED ? null : leadValue.value,
      repoFullName: repoFullName.value.trim() || null,
      productionUrl: productionUrl.value.trim() || null,
      targetDate: targetDate.value.trim() || null,
      techStack: techStack.value,
      infrastructure: infrastructure.value,
      links: cleanedLinks,
    };

    const saved = props.project
      ? await $fetch<Project>(api(`projects/${props.project.id}`), {
          method: "PATCH",
          body: payload,
        })
      : await $fetch<Project>(api("projects"), {
          method: "POST",
          body: payload,
        });

    void refreshProjectOptions();
    toast.add({
      title: props.project ? "Project updated" : "Project created",
      description: saved.name,
      color: "success",
    });
    emit("saved", saved);
    isOpen.value = false;
  } catch (cause) {
    formError.value = apiErrorMessage(cause, "Could not save project. Check the fields and try again.");
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <USlideover
    v-model:open="isOpen"
    :title="isEditing ? 'Edit project' : 'New project'"
    :description="isEditing ? 'Update metadata, ownership, and links.' : 'Add a project or internal asset to this workspace.'"
    :ui="{ content: 'max-w-xl' }"
  >
    <template #body>
      <form id="project-form" class="space-y-5" @submit.prevent="submit">
        <div
          v-if="formError"
          role="alert"
          class="border border-error/50 bg-elevated px-3 py-2.5 text-sm text-error"
        >
          {{ formError }}
        </div>

        <UFormField label="Name" name="name" required>
          <UInput
            v-model="name"
            class="w-full"
            placeholder="Billing service"
            maxlength="120"
            autofocus
          />
        </UFormField>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <UFormField label="Kind" name="kind">
            <USelect v-model="kind" :items="kindItems" class="w-full" />
          </UFormField>

          <UFormField label="Status" name="status">
            <USelect v-model="status" :items="statusItems" class="w-full" />
          </UFormField>

          <UFormField label="Health" name="health">
            <USelect v-model="health" :items="healthItems" class="w-full" />
          </UFormField>
        </div>

        <UFormField label="Description" name="description">
          <UTextarea
            v-model="description"
            class="w-full"
            :rows="3"
            placeholder="What this project or asset does and why it exists."
            maxlength="10000"
          />
        </UFormField>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <UFormField label="Lead" name="lead">
            <USelect v-model="leadValue" :items="leadItems" class="w-full" />
          </UFormField>

          <UFormField label="Target date" name="targetDate">
            <UInput v-model="targetDate" type="date" class="w-full font-mono" />
          </UFormField>
        </div>

        <UFormField
          label="Repository"
          name="repoFullName"
          help="Accepts owner/name or a github.com URL. Stored in lowercase."
        >
          <UInput
            v-model="repoFullName"
            class="w-full font-mono"
            placeholder="acme/billing-api"
            maxlength="300"
          />
        </UFormField>

        <UFormField label="Production URL" name="productionUrl" help="Must start with http:// or https://.">
          <UInput
            v-model="productionUrl"
            type="url"
            class="w-full font-mono"
            placeholder="https://billing.example.com"
            maxlength="2000"
          />
        </UFormField>

        <UFormField
          label="Tech stack"
          name="techStack"
          :hint="`${techStack.length}/${MAX_TAGS}`"
          help="Press Enter after each tag."
        >
          <UInputTags
            v-model="techStack"
            :max="MAX_TAGS"
            class="w-full"
            placeholder="Nuxt, TypeScript, Drizzle"
          />
        </UFormField>

        <UFormField
          label="Infrastructure"
          name="infrastructure"
          :hint="`${infrastructure.length}/${MAX_TAGS}`"
          help="Press Enter after each tag."
        >
          <UInputTags
            v-model="infrastructure"
            :max="MAX_TAGS"
            class="w-full"
            placeholder="Cloudflare Workers, D1, R2"
          />
        </UFormField>

        <div class="space-y-3 border-t border-default pt-4">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="text-sm font-medium text-highlighted">Links</p>
              <p class="text-xs text-muted">Runbooks, dashboards, docs, or staging environments (up to 10).</p>
            </div>
            <UButton
              type="button"
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-plus"
              label="Add link"
              :disabled="links.length >= MAX_LINKS"
              @click="addLink"
            />
          </div>

          <p v-if="!links.length" class="text-xs text-dimmed">No links added yet.</p>

          <div v-else class="space-y-2.5">
            <div
              v-for="(link, index) in links"
              :key="index"
              class="grid grid-cols-1 gap-2 border border-default bg-default p-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]"
            >
              <UInput
                v-model="link.label"
                size="sm"
                placeholder="Label (e.g. Runbook)"
                :aria-label="`Link ${index + 1} label`"
                maxlength="80"
              />
              <UInput
                v-model="link.url"
                size="sm"
                type="url"
                class="font-mono"
                placeholder="https://docs.example.com"
                :aria-label="`Link ${index + 1} URL`"
                maxlength="2000"
              />
              <UButton
                type="button"
                size="sm"
                color="neutral"
                variant="ghost"
                icon="i-lucide-x"
                :aria-label="`Remove link ${index + 1}`"
                @click="removeLink(index)"
              />
            </div>
          </div>
        </div>
      </form>
    </template>

    <template #footer>
      <div class="flex w-full items-center justify-end gap-2">
        <UButton
          type="button"
          color="neutral"
          variant="ghost"
          label="Cancel"
          :disabled="isSubmitting"
          @click="isOpen = false"
        />
        <UButton
          type="submit"
          form="project-form"
          color="primary"
          :label="isEditing ? 'Save changes' : 'Create project'"
          :loading="isSubmitting"
          :disabled="!canSubmit"
        />
      </div>
    </template>
  </USlideover>
</template>
