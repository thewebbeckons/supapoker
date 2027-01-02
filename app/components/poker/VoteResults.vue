<script setup lang="ts">
import { displayCardValue } from "~/utils/card-decks";
import { tallyVotes } from "./tally";

const { votes, cards, average } = defineProps<{
  votes: Record<string, string>;
  cards: string[];
  average: number | null;
}>();

const tallies = computed(() => tallyVotes(votes, cards));
const total = computed(() => Object.keys(votes).length);
const consensus = computed(() => tallies.value.length === 1 && total.value > 1);
</script>

<template>
  <p v-if="!total" class="text-sm text-muted">No votes were cast.</p>
  <div v-else class="grid w-full max-w-lg items-center gap-6 text-start sm:grid-cols-[7rem_minmax(0,1fr)]">
    <div class="justify-self-center text-center">
      <p class="grid h-28 w-20 place-items-center border border-signal-500 bg-signal-950 text-3xl tracking-[-0.04em] text-signal-200">
        {{ average ?? "—" }}
      </p>
      <p class="mt-2 text-xs text-muted">{{ consensus ? "Everyone agrees" : "Average" }}</p>
    </div>
    <ul class="space-y-2.5" aria-label="Votes by card">
      <li v-for="tally in tallies" :key="tally.value" class="grid grid-cols-[3.5rem_minmax(0,1fr)_4.5rem] items-center gap-3">
        <span class="truncate text-end font-mono text-sm text-highlighted" :title="displayCardValue(tally.value)">
          <UIcon v-if="tally.value === '☕'" name="i-lucide-coffee" role="img" aria-label="Break" />
          <template v-else>{{ displayCardValue(tally.value) }}</template>
        </span>
        <span class="h-1 bg-accented" aria-hidden="true">
          <span class="block h-full origin-left bg-signal-500 transition-[width] duration-200" :style="{ width: `${(tally.count / total) * 100}%` }" />
        </span>
        <span class="font-mono text-xs text-muted">{{ tally.count }} of {{ total }}</span>
      </li>
    </ul>
  </div>
</template>
