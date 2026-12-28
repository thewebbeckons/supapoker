<script setup lang="ts">
import type { WorkItem } from "#shared/types/planning";
import { DEFAULT_CARD_DECK_ID, parseCustomCardValues, cardValuesValidationError, type CardDeckId } from "~/utils/card-decks";

definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
const { api, slug } = useWorkspace();
const { open, revision } = useWorkItemPanel();
const pipeline = usePipeline();
const toast = useToast();
const selected = ref<string[]>([]);
const dialog = ref(false);
const roomId = ref("");
const name = ref("");
const deck = ref<CardDeckId>(DEFAULT_CARD_DECK_ID);
const custom = ref("");
const busy = ref("");
const { data, status, error, refresh } = useAsyncData(
  () => `planning-${slug.value}`,
  () => $fetch<{ items: WorkItem[]; rooms: { id: string; name: string }[] }>(api("planning")),
  { watch: [revision] },
);
const groups = computed(() => {
  const items = data.value?.items ?? [];
  return [
    { title: "Needs estimate", selectable: true, rows: items.filter(i => i.estimate === null && !i.pokerRoomId) },
    { title: "Awaiting results", selectable: false, rows: items.filter(i => i.estimate === null && i.pokerRoomId) },
    { title: "Recently estimated", selectable: false, rows: items.filter(i => i.estimate !== null) },
  ];
});
watch(data, () => {
  selected.value = selected.value.filter(id => groups.value[0]!.rows.some(i => i.id === id));
});
watch(slug, () => {
  dialog.value = false;
  roomId.value = "";
  selected.value = [];
});

async function submit(itemId?: string) {
  if (busy.value) return;
  busy.value = itemId ?? "send";
  try {
    if (itemId) {
      await $fetch(api("planning/sync"), { method: "POST", body: { itemId } });
      toast.add({ title: "Checked room for results" });
    } else {
      const destination = roomId.value ? { roomId: roomId.value } : {
        name: name.value, cardDeckId: deck.value,
        cardValues: deck.value === "custom" ? parseCustomCardValues(custom.value) : undefined,
      };
      const result = await $fetch<{ roomId: string }>(api("planning/send"), {
        method: "POST", body: { itemIds: selected.value, destination },
      });
      dialog.value = false;
      selected.value = [];
      await navigateTo(`/rooms/${result.roomId}`);
      return;
    }
  } catch (err) {
    toast.add({ color: "error", title: apiErrorMessage(err, "Planning update failed. Sync any items awaiting results.") });
    dialog.value = false;
  } finally {
    busy.value = "";
  }
  await Promise.all([refresh(), pipeline.refresh()]);
}
</script>

<template>
  <WorkspacePage id="planning" title="Planning poker">
    <template #actions>
      <UButton color="neutral" variant="ghost" icon="i-lucide-refresh-cw" aria-label="Refresh items" @click="refresh()" />
      <UButton :disabled="!selected.length" @click="dialog = true">Send{{ selected.length ? ' (' + selected.length + ')' : '' }}</UButton>
    </template>
    <p v-if="error" role="alert">{{ apiErrorMessage(error, "Couldn’t load planning items.") }}</p>
    <p v-else-if="status === 'pending' && !data" role="status">Loading backlog…</p>
    <WorkspaceEmptyState v-else-if="!data?.items.length" icon="i-lucide-spade" title="No backlog items"
      description="Accepted requests appear here for estimation." />
    <div v-else class="space-y-8">
      <section v-for="group in groups.filter(g => g.rows.length)" :key="group.title">
        <h2 class="flex flex-wrap items-center gap-2 border-b border-default pb-3 font-medium">
          {{ group.title }} <span class="font-mono text-sm text-muted">{{ group.rows.length }}</span>
          <span v-if="group.selectable" class="ml-auto text-xs text-muted">Select up to 50</span>
        </h2>
        <div v-for="item in group.rows" :key="item.id" class="flex flex-wrap items-center gap-3 border-b border-default py-3 text-sm">
          <input type="checkbox" class="size-4 accent-signal-500" v-if="group.selectable" v-model="selected" :value="item.id" :aria-label="'Select ' + item.ref"
            :disabled="selected.length >= 50 && !selected.includes(item.id)" />
          <button class="flex min-w-36 flex-1 flex-wrap items-baseline gap-x-3 text-left hover:underline" @click="open(item.number)">
            <span class="font-mono text-xs text-muted">{{ item.ref }}</span>
            <span class="wrap-anywhere">{{ item.title }}</span>
          </button>
          <span v-if="item.estimate !== null" class="font-mono">{{ item.estimate }}</span>
          <div v-else-if="item.pokerRoomId" class="ml-auto flex gap-1">
            <UButton color="neutral" variant="ghost" size="sm" :to="'/rooms/' + item.pokerRoomId">Open room</UButton>
            <UButton color="neutral" variant="outline" size="sm" :loading="busy === item.id" @click="submit(item.id)">Sync</UButton>
          </div>
        </div>
      </section>
    </div>
    <UModal v-model:open="dialog" title="Send to room" description="Everyone in the room can see the selected item titles." scrollable>
      <template #body>
        <form class="space-y-5" @submit.prevent="submit()">
          <label class="block text-sm">Destination
            <select v-model="roomId" class="mt-2 block w-full border border-default bg-default p-2">
              <option value="">New room</option>
              <option v-for="room in data?.rooms" :key="room.id" :value="room.id">{{ room.name }}</option>
            </select>
          </label>
          <template v-if="!roomId">
            <UFormField label="Room name" required>
              <UInput v-model="name" required maxlength="120" class="w-full" />
            </UFormField>
            <RoomCardDeckPicker v-model:deck-id="deck" v-model:custom-values="custom" />
          </template>
          <div class="flex justify-end gap-2">
            <UButton color="neutral" variant="ghost" @click="dialog = false">Cancel</UButton>
            <UButton type="submit" :loading="busy === 'send'" :disabled="!selected.length || (!roomId && (!name.trim() || (deck === 'custom' && !!cardValuesValidationError(parseCustomCardValues(custom)))))">Send to room</UButton>
          </div>
        </form>
      </template>
    </UModal>
  </WorkspacePage>
</template>
