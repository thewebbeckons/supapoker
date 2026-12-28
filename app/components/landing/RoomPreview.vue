<script setup lang="ts">
const cards = ["0", "1", "2", "3", "5", "8", "13", "?"];

const selectedCard = ref("5");
const isRevealed = ref(false);
const pokeBurstKey = ref(0);

const teammates = [
  { name: "Sarah", role: "Facilitator", initials: "SM", vote: "5", voted: true },
  { name: "Alex", role: "Member", initials: "AK", vote: "5", voted: true },
  { name: "Jordan", role: "Member", initials: "JP", vote: "8", voted: false },
];

const stories = [
  { ref: "OPS-42", title: "Retry failed billing webhooks with exponential backoff", estimate: null as string | null, active: true },
  { ref: "OPS-45", title: "Export invoice CSV with tax breakdown", estimate: "2", active: false },
  { ref: "OPS-48", title: "Rotate webhook signing secret without downtime", estimate: "3", active: false },
];

const votedCount = computed(() => {
  const teammateVotes = teammates.filter(player => player.voted || isRevealed.value).length;
  return teammateVotes + 1;
});

function selectCard(card: string) {
  selectedCard.value = card;
}

function toggleReveal() {
  isRevealed.value = !isRevealed.value;
}

function pokeTeam() {
  pokeBurstKey.value += 1;
}
</script>

<template>
  <div class="border border-default bg-muted">
    <ClientOnly>
      <RoomBirdBurst :burst-key="pokeBurstKey" />
    </ClientOnly>

    <!-- Header bar -->
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default bg-elevated px-4 py-3 text-xs">
      <div class="flex items-center gap-2.5">
        <span class="font-mono text-dimmed">/w/platform/planning</span>
        <span class="hidden text-dimmed sm:inline" aria-hidden="true">·</span>
        <span class="hidden text-muted sm:inline">Illustrative poker table</span>
      </div>
      <div class="flex items-center gap-2 text-muted">
        <span class="size-1.5 bg-signal-400" aria-hidden="true" />
        <span class="font-mono text-[11px]">Live sync</span>
      </div>
    </div>

    <div class="grid divide-y divide-default lg:grid-cols-[minmax(0,1fr)_16rem] lg:divide-x lg:divide-y-0">
      <!-- Main table -->
      <div class="flex min-w-0 flex-col">
        <!-- Story header -->
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default px-5 py-4">
          <div class="min-w-0">
            <div class="flex items-center gap-2 text-xs">
              <span class="font-mono text-signal-400">OPS-42</span>
              <span class="text-dimmed">Backlog item</span>
            </div>
            <p class="mt-1 truncate text-sm font-medium text-highlighted sm:text-base">
              Retry failed billing webhooks with exponential backoff
            </p>
          </div>
          <UButton
            :label="isRevealed ? 'Hide votes' : 'Reveal votes'"
            :icon="isRevealed ? 'i-lucide-eye-off' : 'i-lucide-eye'"
            color="neutral"
            variant="outline"
            size="sm"
            @click="toggleReveal"
          />
        </div>

        <!-- Voting stage -->
        <div class="dotted flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6 sm:py-10">
          <div class="flex items-center gap-2 text-xs text-muted">
            <span class="size-1.5" :class="isRevealed ? 'bg-success' : 'bg-signal-400'" aria-hidden="true" />
            <span>{{ isRevealed ? "Votes revealed — ready to save estimate" : "Blind voting open — pick a card" }}</span>
          </div>

          <!-- Interactive card deck -->
          <div
            class="mt-6 grid w-full max-w-xl grid-cols-4 gap-2 sm:grid-cols-8"
            role="group"
            aria-label="Choose an illustrative estimate card"
          >
            <button
              v-for="card in cards"
              :key="card"
              type="button"
              :aria-pressed="selectedCard === card"
              class="poker-card relative flex h-20 flex-col items-center justify-center border font-mono text-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:h-24"
              :class="[
                selectedCard === card
                  ? '-translate-y-1 border-signal-400 bg-elevated text-signal-400'
                  : 'border-default bg-default text-toned hover:border-accented hover:text-highlighted',
              ]"
              @click="selectCard(card)"
            >
              <span class="absolute top-1.5 left-1.5 text-[10px] leading-none text-dimmed">{{ card }}</span>
              <span>{{ card }}</span>
              <span class="absolute right-1.5 bottom-1.5 rotate-180 text-[10px] leading-none text-dimmed">{{ card }}</span>
            </button>
          </div>

          <div class="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted">
            <span>Your card: <strong class="font-mono font-medium text-signal-400">{{ selectedCard }}</strong></span>
            <span v-if="isRevealed" class="text-toned">
              Team spread: <span class="font-mono text-highlighted">5, 5, 8, {{ selectedCard }}</span>
            </span>
          </div>
        </div>

        <!-- Backlog queue strip -->
        <div class="border-t border-default bg-muted">
          <div class="flex items-center justify-between border-b border-muted px-5 py-2 text-xs text-dimmed">
            <span>Backlog queue</span>
            <span class="font-mono">3 items</span>
          </div>
          <ul class="divide-y divide-muted text-xs">
            <li
              v-for="story in stories"
              :key="story.ref"
              class="flex items-center gap-3 px-5 py-2.5"
              :class="story.active ? 'bg-elevated text-highlighted' : 'text-muted'"
            >
              <span class="font-mono" :class="story.active ? 'text-signal-400' : 'text-dimmed'">{{ story.ref }}</span>
              <span class="truncate">{{ story.title }}</span>
              <span class="ms-auto shrink-0 font-mono" :class="story.active && isRevealed ? 'text-signal-400' : 'text-dimmed'">
                {{ story.active ? (isRevealed ? selectedCard : "Voting") : story.estimate }}
              </span>
            </li>
          </ul>
        </div>
      </div>

      <!-- Sidebar: players & poke -->
      <aside class="flex flex-col justify-between bg-elevated p-4">
        <div>
          <div class="flex items-center justify-between border-b border-default pb-3 text-xs">
            <span class="text-muted">At the table</span>
            <span class="font-mono text-highlighted">4</span>
          </div>

          <ul class="mt-3 divide-y divide-muted text-xs">
            <li class="flex items-center justify-between py-2.5">
              <div class="flex items-center gap-2.5">
                <span class="flex size-7 items-center justify-center border border-signal-500 bg-default font-mono text-[11px] text-signal-400">
                  YO
                </span>
                <div>
                  <p class="font-medium text-highlighted">You</p>
                  <p class="text-[11px] text-dimmed">Online</p>
                </div>
              </div>
              <span class="font-mono text-xs text-signal-400">{{ selectedCard }}</span>
            </li>

            <li v-for="player in teammates" :key="player.name" class="flex items-center justify-between py-2.5">
              <div class="flex items-center gap-2.5">
                <span class="flex size-7 items-center justify-center border border-default bg-default font-mono text-[11px] text-toned">
                  {{ player.initials }}
                </span>
                <div>
                  <p class="font-medium text-toned">{{ player.name }}</p>
                  <p class="text-[11px] text-dimmed">{{ player.role }}</p>
                </div>
              </div>
              <span v-if="isRevealed" class="font-mono text-xs text-highlighted">{{ player.vote }}</span>
              <span
                v-else
                class="size-2"
                :class="player.voted ? 'bg-signal-400' : 'border border-accented bg-default'"
                :title="player.voted ? 'Voted' : 'Thinking'"
              />
            </li>
          </ul>
        </div>

        <div class="mt-6 space-y-3 border-t border-default pt-4">
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <span class="text-muted">Votes in</span>
              <span class="font-mono text-highlighted">{{ votedCount }}/4</span>
            </div>
            <div class="h-1 w-full bg-default">
              <div
                class="h-full bg-signal-500 transition-all"
                :style="{ width: `${(votedCount / 4) * 100}%` }"
              />
            </div>
          </div>

          <UButton
            label="Poke team"
            icon="i-lucide-bird"
            color="neutral"
            variant="outline"
            size="sm"
            block
            aria-label="Poke the team with a visual bird burst"
            @click="pokeTeam"
          />
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.poker-card {
  transition: transform 180ms var(--ease-signal), border-color 180ms var(--ease-signal), color 180ms var(--ease-signal);
}
</style>
