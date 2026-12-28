<script setup lang="ts">
import type { ProjectUpdate } from "#shared/types/planning";
import { apiErrorMessage } from "~/utils/api-error";

const props = defineProps<{
  projectId: string;
  updates: ProjectUpdate[];
  currentUserId: string | null;
}>();

const emit = defineEmits<{
  deleted: [updateId: string];
}>();

const { api } = useWorkspace();
const toast = useToast();

const armedDeleteId = ref<string | null>(null);
const deletingId = ref<string | null>(null);

function formatDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toISOString().slice(0, 10);
}

function formatAge(iso: string) {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const minutes = Math.floor(diffMs / 60_000);
  const hours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(diffMs / 86_400_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 14) return `${days}d ago`;
  if (days < 60) return `${Math.floor(days / 7)}w ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

async function confirmDelete(updateId: string) {
  if (deletingId.value) return;
  deletingId.value = updateId;
  try {
    await $fetch(api(`projects/${props.projectId}/updates/${updateId}`), {
      method: "DELETE",
    });
    armedDeleteId.value = null;
    toast.add({ title: "Update deleted", color: "neutral" });
    emit("deleted", updateId);
  } catch (cause) {
    toast.add({
      title: "Could not delete update",
      description: apiErrorMessage(cause, "Try again."),
      color: "error",
    });
  } finally {
    deletingId.value = null;
  }
}
</script>

<template>
  <div v-if="!updates.length" class="dotted border border-default px-4 py-8 text-center">
    <p class="text-sm text-muted">No status updates yet. Post the first update above.</p>
  </div>

  <ol v-else class="divide-y divide-default border border-default bg-muted">
    <li v-for="update in updates" :key="update.id" class="space-y-2.5 p-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex min-w-0 flex-wrap items-center gap-2">
          <ProjectHealthBadge :health="update.health" size="xs" />

          <div class="flex min-w-0 items-center gap-1.5 text-xs text-toned">
            <UAvatar
              v-if="update.author"
              :src="update.author.avatar ?? undefined"
              :alt="update.author.name"
              size="3xs"
            />
            <span class="truncate font-medium">{{ update.author?.name ?? "Unknown member" }}</span>
          </div>

          <span class="text-dimmed" aria-hidden="true">·</span>

          <UTooltip :text="update.createdAt">
            <time :datetime="update.createdAt" class="font-mono text-xs text-muted">
              {{ formatAge(update.createdAt) }}
              <span class="text-dimmed">({{ formatDate(update.createdAt) }})</span>
            </time>
          </UTooltip>
        </div>

        <div v-if="currentUserId && update.author?.id === currentUserId" class="flex items-center gap-1">
          <template v-if="armedDeleteId === update.id">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              label="Cancel"
              :disabled="deletingId === update.id"
              @click="armedDeleteId = null"
            />
            <UButton
              size="xs"
              color="error"
              variant="soft"
              label="Delete"
              :loading="deletingId === update.id"
              @click="confirmDelete(update.id)"
            />
          </template>
          <UButton
            v-else
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-lucide-trash-2"
            aria-label="Delete update"
            @click="armedDeleteId = update.id"
          />
        </div>
      </div>

      <p class="whitespace-pre-wrap break-words text-sm leading-relaxed text-default">
        {{ update.body }}
      </p>
    </li>
  </ol>
</template>
