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
      <BirdBurst :burst-key="pokeBurstKey" />
    </ClientOnly>

    <!-- Header bar -->
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default bg-elevated px-4 py-2.5 text-xs">
      <div class="flex items-center gap-2">
        <span class="text-highlighted">Planning poker table</span>
        <span class="text-dimmed" aria-hidden="true">·</span>
        <span class="font-mono text-signal-400">OPS-42</span>
      </div>
      <div class="flex items-center gap-2 text-muted">
        <span class="size-1.5 bg-signal-400" aria-hidden="true" />
        <span class="font-mono text-[11px]">Live Durable Object sync</span>
      </div>
    </div>

    <div class="grid divide-y divide-default lg:grid-cols-[minmax(0,1fr)_16rem] lg:divide-x lg:divide-y-0">
      <!-- Main voting felt -->
      <div class="flex min-w-0 flex-col">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default px-4 py-3.5 sm:px-5">
          <div class="min-w-0">
            <p class="truncate text-sm font-medium text-highlighted">
              Retry failed billing webhooks with exponential backoff
            </p>
            <p class="mt-0.5 text-xs text-muted">
              {{ isRevealed ? "Votes revealed — save the estimate back to the backlog item." : "Blind voting open — pick a card to try the table." }}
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

        <div class="dotted flex flex-1 flex-col items-center justify-center px-4 py-6 sm:px-6 sm:py-8">
          <div
            class="grid w-full max-w-xl grid-cols-4 gap-2 sm:grid-cols-8"
            role="group"
            aria-label="Choose an illustrative estimate card"
          >
            <button
              v-for="card in cards"
              :key="card"
              type="button"
              :aria-pressed="selectedCard === card"
              class="poker-card relative flex h-18 flex-col items-center justify-center border font-mono text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:h-22 sm:text-lg"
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

          <div class="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted">
            <span>Your card: <strong class="font-mono font-medium text-signal-400">{{ selectedCard }}</strong></span>
            <span v-if="isRevealed" class="text-toned">
              Spread: <span class="font-mono text-highlighted">5, 5, 8, {{ selectedCard }}</span>
            </span>
          </div>
        </div>
      </div>

      <!-- Players & poke -->
      <aside class="flex flex-col justify-between bg-elevated p-4">
        <div>
          <div class="flex items-center justify-between border-b border-default pb-2.5 text-xs">
            <span class="text-muted">At the table</span>
            <span class="font-mono text-highlighted">4</span>
          </div>

          <ul class="mt-2 divide-y divide-muted text-xs">
            <li class="flex items-center justify-between py-2">
              <div class="flex items-center gap-2.5">
                <span class="flex size-6 items-center justify-center border border-signal-500 bg-default font-mono text-[10px] text-signal-400">
                  YO
                </span>
                <span class="font-medium text-highlighted">You</span>
              </div>
              <span class="font-mono text-xs text-signal-400">{{ selectedCard }}</span>
            </li>

            <li v-for="player in teammates" :key="player.name" class="flex items-center justify-between py-2">
              <div class="flex items-center gap-2.5">
                <span class="flex size-6 items-center justify-center border border-default bg-default font-mono text-[10px] text-toned">
                  {{ player.initials }}
                </span>
                <span class="font-medium text-toned">{{ player.name }}</span>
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

        <div class="mt-4 space-y-3 border-t border-default pt-3">
          <div class="flex items-center justify-between text-xs">
            <span class="text-muted">Votes in</span>
            <span class="font-mono text-highlighted">{{ votedCount }}/4</span>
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
