<script setup lang="ts">
import { displayCardValue, parseCustomCardValues, type CardDeckId } from "~/utils/card-decks";
import { HIDDEN_VOTE } from "~/utils/room-realtime";

definePageMeta({ layout: "workspace", middleware: ["registered-auth"] });
const { api, slug, can, workspace } = useWorkspace();
const { user } = useCurrentUser();
const { open, revision } = useWorkItemPanel();
const pipeline = usePipeline();
const toast = useToast();
const enabled = computed(() => can("member"));
const { room, players, votes, stories, lastPokeId, error, status, refresh, isConnected, updateVotes } = useRoomRealtime(slug, enabled);
const active = computed(() => stories.value.find(s => ["active", "voting", "voted"].includes(s.status)));
const voting = computed(() => active.value?.status === "voting");
const revealed = computed(() => active.value?.status === "voted");
const queue = computed(() => stories.value.filter(s => s.status === "pending"));
const present = computed(() => players.value.filter(p => p.isOnline || votes.value[p.id]));
const burst = ref(0);
const busy = ref(false);
const picking = ref(false);
const settings = ref(false);
const completing = ref(false);
const selected = ref<string[]>([]);
const deck = ref<CardDeckId>("modified-fibonacci");
const custom = ref("");
const backlog = useAsyncData(
  () => `poker-backlog-${slug.value}`,
  () => $fetch<{ id: string; number: number; title: string }[]>(api("poker/backlog")),
  { immediate: false },
);
watch(lastPokeId, id => { if (id) burst.value++; });
watch(picking, value => {
  selected.value = [];
  if (value) void backlog.refresh();
});
watch(slug, () => { picking.value = settings.value = completing.value = false; });
watch([() => active.value?.id, revealed], () => { completing.value = false; });
watch(settings, value => {
  if (!value || !room.value) return;
  deck.value = room.value.cardDeckId;
  custom.value = room.value.cardValues.join(", ");
});

async function act(type: string, fields: Record<string, unknown> = {}) {
  if (busy.value) return;
  busy.value = true;
  try {
    const result = await $fetch<{ ok: boolean }>(api("poker/actions"), {
      method: "POST", body: { type, storyId: active.value?.id, ...fields },
    });
    if (!result.ok) throw new Error();
    if (type === "complete" || type === "sync") await pipeline.refresh();
    if (type === "add") picking.value = false;
    if (type === "deck") settings.value = false;
    if (!isConnected.value || type === "sync") await refresh();
  } catch (err) {
    toast.add({ color: "error", title: apiErrorMessage(err, "Table update failed. Sync the table to retry.") });
    if (picking.value) {
      selected.value = [];
      await backlog.refresh();
    }
  } finally {
    busy.value = false;
  }
}
// Voting has its own path: the card responds at once, and changing your mind
// while a vote is saving sends the latest choice next.
interface PendingVote { storyId: string; value: string }
const pendingVote = shallowRef<PendingVote | null>(null);
const isSavingVote = ref(false);
const myVote = computed(() => {
  if (pendingVote.value && pendingVote.value.storyId === active.value?.id) return pendingVote.value.value;
  return votes.value[user.value?.id ?? ""] ?? null;
});

async function vote(value: string) {
  if (!active.value || !voting.value) return;
  pendingVote.value = { storyId: active.value.id, value };
  if (isSavingVote.value) return;

  isSavingVote.value = true;
  try {
    while (pendingVote.value) {
      const sending: PendingVote = pendingVote.value;
      await $fetch(api("poker/actions"), { method: "POST", body: { type: "vote", ...sending } });
      if (pendingVote.value === sending) {
        const voter = user.value?.id;
        if (voter && active.value?.id === sending.storyId) updateVotes(current => ({ ...current, [voter]: sending.value }));
        pendingVote.value = null;
      }
    }
  } catch (cause) {
    pendingVote.value = null;
    toast.add({ color: "error", title: apiErrorMessage(cause, "Your vote wasn't saved. Pick the card again.") });
  } finally {
    isSavingVote.value = false;
  }
}

watch([enabled, slug, revision], () => { if (enabled.value) void act("sync"); }, { immediate: true });
</script>

<template>
  <WorkspacePage id="planning" title="Planning poker">
    <template #actions>
      <UButton icon="i-lucide-refresh-cw" aria-label="Sync table" color="neutral" variant="ghost" :disabled="busy" @click="act('sync')" />
      <UButton v-if="can('admin')" icon="i-lucide-settings" aria-label="Change deck" color="neutral" variant="ghost" :disabled="voting" @click="settings = true" />
    </template>
    <PokerBirdBurst :burst-key="burst" />
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="!room && !error" role="status">{{ workspace && !enabled ? 'Only workspace members can play.' : 'Loading table…' }}</p>
    <div v-if="room" class="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <section class="min-w-0 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2 text-sm text-muted" role="status">
            <span class="size-2" :class="isConnected ? 'bg-signal-500' : 'bg-muted'" />
            {{ isConnected ? players.filter(p => p.isOnline).length + ' online' : status }}
          </div>
          <UButton color="neutral" variant="outline" icon="i-lucide-bird" @click="act('poke')">Poke players</UButton>
        </div>
        <div class="dotted border border-default p-4 sm:p-8">
          <div class="flex min-h-36 flex-wrap items-center justify-center gap-5">
            <div v-for="p in present" :key="p.id" class="grid w-20 justify-items-center gap-2">
              <div class="grid h-20 w-14 place-items-center border text-lg font-medium transition-transform"
                :class="votes[p.id] ? '-translate-y-1 border-signal-500 bg-elevated' : 'border-default bg-default'">
                <UIcon v-if="votes[p.id] === HIDDEN_VOTE" name="i-lucide-spade" aria-label="Voted" />
                <span v-else-if="votes[p.id]" class="max-w-full text-center text-sm wrap-anywhere">{{ displayCardValue(votes[p.id]!) }}</span>
                <UAvatar v-else :src="p.avatar || undefined" :alt="p.name" />
              </div>
              <span class="max-w-full truncate text-xs">{{ p.id === user?.id ? 'You' : p.name }}</span>
            </div>
          </div>
          <div v-if="active" class="mt-5 grid justify-items-center gap-4 border border-default bg-default p-5 text-center">
            <button class="text-lg font-medium wrap-anywhere hover:underline" @click="open(Number(active.title.split(' ')[0]?.split('-')[1]))">{{ active.title }}</button>
            <template v-if="voting">
              <PokerTimer :story="active" />
              <UButton :disabled="busy" @click="act('stopVote')">Reveal votes ({{ Object.keys(votes).length }})</UButton>
            </template>
            <template v-else-if="revealed">
              <PokerVoteResults :votes="votes" :cards="room.cardValues" :average="active.voteAverage" />
              <div class="flex flex-wrap justify-center gap-2">
                <UButton color="neutral" variant="outline" @click="act('startVote')">Vote again</UButton>
                <UButton @click="completing = true">Complete</UButton>
              </div>
            </template>
            <UButton v-else @click="act('startVote')">Start voting</UButton>
            <UButton v-if="!voting" color="neutral" variant="ghost" size="xs" @click="act('remove')">Return to backlog</UButton>
          </div>
          <p v-else class="py-8 text-center text-muted">{{ queue.length ? 'Choose an item from the queue.' : 'Add a backlog item to start voting.' }}</p>
        </div>
        <PokerVoteCards :cards="room.cardValues" :selected="myVote" :open="voting" @vote="vote" />
      </section>
      <aside class="min-w-0">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default pb-3">
          <h2 class="font-medium">Queue <span class="font-mono text-muted">{{ queue.length }}</span></h2>
          <UButton color="neutral" variant="outline" icon="i-lucide-plus" @click="picking = true">Add from backlog</UButton>
        </div>
        <p v-if="!queue.length" class="py-5 text-sm text-muted">No items waiting</p>
        <div v-for="s in queue" :key="s.id" class="flex items-center gap-2 border-b border-default py-3">
          <button class="flex-1 text-left text-sm wrap-anywhere hover:underline" :disabled="!!active || busy" @click="act('setActive', { storyId: s.id })">{{ s.title }}</button>
          <UButton v-if="!active" icon="i-lucide-play" :aria-label="'Select ' + s.title" color="neutral" variant="ghost" @click="act('setActive', { storyId: s.id })" />
          <UButton icon="i-lucide-x" :aria-label="'Remove ' + s.title" color="neutral" variant="ghost" @click="act('remove', { storyId: s.id })" />
        </div>
      </aside>
      <PokerStoryCompleteModal v-model="completing" :story="active ?? null" :cards="room.cardValues" @confirm="act('complete', { estimate: $event })" />
    </div>
    <UModal v-model:open="picking" title="Add from backlog" description="Select up to 50 unestimated items.">
      <template #body>
        <p v-if="backlog.pending.value">Loading backlog…</p>
        <p v-else-if="backlog.error.value" role="alert">Couldn’t load the backlog.</p>
        <p v-else-if="!backlog.data.value?.length">No items need an estimate.</p>
        <label v-for="item in backlog.data.value" :key="item.id" class="flex items-center gap-3 border-b border-default py-3 text-sm">
          <input v-model="selected" type="checkbox" :value="item.id" :disabled="selected.length >= 50 && !selected.includes(item.id)">
          <span class="font-mono text-muted">{{ workspace?.itemPrefix }}-{{ item.number }}</span>
          <span class="wrap-anywhere">{{ item.title }}</span>
        </label>
      </template>
      <template #footer><UButton :disabled="!selected.length || busy" @click="act('add', { itemIds: selected })">Add to queue</UButton></template>
    </UModal>
    <UModal v-model:open="settings" title="Change deck" scrollable>
      <template #body><PokerCardDeckPicker v-model:deck-id="deck" v-model:custom-values="custom" /></template>
      <template #footer><UButton :disabled="busy || voting" @click="act('deck', { deck, cards: deck === 'custom' ? parseCustomCardValues(custom) : [] })">Save deck</UButton></template>
    </UModal>
  </WorkspacePage>
</template>
