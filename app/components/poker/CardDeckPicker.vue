<script setup lang="ts">
import type { CardDeckId } from "~/utils/card-decks";
import {
  CARD_DECK_PRESETS,
  cardValuesValidationError,
  displayCardValue,
  getCardDeckPreset,
  parseCustomCardValues,
} from "~/utils/card-decks";

const deckId = defineModel<CardDeckId>("deckId", { required: true });
const customValues = defineModel<string>("customValues", { required: true });

const customCards = computed(() => parseCustomCardValues(customValues.value));
const customError = computed(() => cardValuesValidationError(customCards.value));
const previewCards = computed(() => {
  if (deckId.value === "custom") return customCards.value;
  return [...(getCardDeckPreset(deckId.value)?.values ?? [])];
});

const choices = [
  ...CARD_DECK_PRESETS,
  {
    id: "custom" as const,
    name: "Custom",
    description: "Build a deck that matches your team's own language.",
    values: [] as readonly string[],
  },
];
</script>

<template>
  <div class="deck-picker">
    <div class="deck-options" role="radiogroup" aria-label="Card deck">
      <button
        v-for="choice in choices"
        :key="choice.id"
        type="button"
        class="deck-option"
        :class="{ selected: deckId === choice.id }"
        role="radio"
        :aria-checked="deckId === choice.id"
        @click="deckId = choice.id"
      >
        <span class="deck-option-heading">
          <UIcon :name="choice.id === 'custom' ? 'i-lucide-sliders-horizontal' : 'i-lucide-layers-3'" />
          <strong>{{ choice.name }}</strong>
          <UIcon v-if="deckId === choice.id" name="i-lucide-circle-check" class="selected-icon" />
        </span>
        <span>{{ choice.description }}</span>
        <span v-if="choice.values.length" class="deck-sample">
          {{ choice.values.slice(0, 5).map(displayCardValue).join(' · ') }}{{ choice.values.length > 5 ? ' · …' : '' }}
        </span>
      </button>
    </div>

    <UFormField
      v-if="deckId === 'custom'"
      label="Custom card values"
      description="Separate values with commas or new lines. Values appear in this order."
      :error="customError ?? undefined"
      required
    >
      <UTextarea
        v-model="customValues"
        class="w-full"
        :rows="2"
        autoresize
        placeholder="XS, S, M, L, XL"
      />
    </UFormField>

    <div class="deck-preview" aria-live="polite">
      <div class="preview-heading">
        <span>Table preview</span>
        <small>{{ previewCards.length }} cards</small>
      </div>
      <div v-if="previewCards.length" class="preview-cards">
        <span
          v-for="value in previewCards"
          :key="value"
          class="preview-card"
          :class="{ wide: displayCardValue(value).length > 3 }"
          :aria-label="value === '☕' ? 'Break' : undefined"
        >
          <UIcon v-if="value === '☕'" name="i-lucide-coffee" />
          <template v-else>{{ displayCardValue(value) }}</template>
        </span>
      </div>
      <p v-else>Add values to preview your custom deck.</p>
    </div>
  </div>
</template>

<style scoped>
.deck-picker, .deck-options, .deck-option { display: grid; gap: .65rem; }
.deck-options { grid-template-columns: repeat(auto-fit,minmax(min(100%, 12rem),1fr)); }
.deck-option, .deck-preview { min-width: 0; padding: .8rem; border: 1px solid var(--ui-border); text-align: left; font-size: .8rem; color: var(--ui-text-muted); }
.deck-option:hover { background: var(--ui-bg-elevated); }
.deck-option.selected { border-color: var(--color-signal-500); color: var(--ui-text-highlighted); }
.deck-option-heading, .preview-heading, .preview-cards { display: flex; align-items: center; gap: .5rem; }
.deck-option-heading strong { font-weight: 500; }
.preview-cards { overflow-x: auto; padding-top: .6rem; }
.preview-card { padding: .5rem; background: var(--ui-bg-elevated); }
</style>
