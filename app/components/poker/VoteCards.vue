<script setup lang="ts">
import { displayCardValue } from "~/utils/card-decks";

const { cards, selected, open } = defineProps<{
  cards: string[];
  /** The caller's own vote. */
  selected: string | null;
  /** Whether a vote is in progress. */
  open: boolean;
}>();
const emit = defineEmits<{ vote: [value: string] }>();

const hand = computed(() => cards.map(value => ({
  value,
  label: value === "☕" ? "Break" : displayCardValue(value),
  icon: value === "☕" ? "i-lucide-coffee" : null,
  wide: value !== "☕" && displayCardValue(value).length > 3,
})));
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap justify-center gap-1.5 sm:gap-2.5" role="group" aria-label="Your cards">
      <button
        v-for="card in hand"
        :key="card.value"
        type="button"
        class="hand-card group relative grid h-20 place-items-center border sm:h-26"
        :class="[
          card.wide ? 'w-18 sm:w-22' : 'w-12.5 sm:w-16',
          selected === card.value
            ? '-translate-y-2 border-signal-500 bg-signal-950 text-signal-200'
            : 'border-accented bg-elevated text-toned enabled:hover:-translate-y-1 enabled:hover:border-inverted/40 enabled:hover:text-highlighted',
        ]"
        :aria-pressed="selected === card.value"
        :aria-label="`Vote ${card.label}`"
        :disabled="!open"
        @click="emit('vote', card.value)"
      >
        <span class="absolute start-1.5 top-1 max-w-[80%] truncate font-mono text-[0.625rem] leading-none opacity-70 mt-0.5" aria-hidden="true">
          <UIcon v-if="card.icon" :name="card.icon" class="size-2.5" /><template v-else>{{ card.label }}</template>
        </span>
        <UIcon v-if="card.icon" :name="card.icon" class="size-5 sm:size-6" aria-hidden="true" />
        <span v-else class="px-1 text-center wrap-anywhere" :class="card.wide ? 'text-xs' : 'text-xl tracking-[-0.04em] sm:text-3xl'">{{ card.label }}</span>
        <span class="absolute bottom-1 end-1.5 max-w-[80%] rotate-180 truncate font-mono text-[0.625rem] leading-none opacity-70 mb-0.5" aria-hidden="true">
          <UIcon v-if="card.icon" :name="card.icon" class="size-2.5" /><template v-else>{{ card.label }}</template>
        </span>
      </button>
    </div>
    <p class="text-center text-sm text-muted" role="status">
      <template v-if="!open">Cards open when voting starts</template>
      <template v-else-if="selected">You voted {{ selected === "☕" ? "for a break" : displayCardValue(selected) }}. Pick another card to change it.</template>
      <template v-else>Pick a card. Nobody sees it until the reveal.</template>
    </p>
  </div>
</template>

<style scoped>
.hand-card {
  transition: translate 180ms var(--ease-signal), border-color 180ms, color 180ms, background-color 180ms;
}

.hand-card:focus-visible {
  outline: 2px solid var(--color-signal-500);
  outline-offset: 2px;
}

.hand-card:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
</style>
