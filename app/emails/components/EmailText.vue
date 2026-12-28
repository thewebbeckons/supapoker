<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    tone?: "default" | "muted";
    margin?: string;
  }>(),
  {
    tone: "default",
    margin: "0 0 16px",
  },
);

const sansStack =
  "'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const textStyle = computed(() => ({
  margin: props.margin,
  color: props.tone === "muted" ? "#8e8e98" : "#d4d4d9",
  fontFamily: sansStack,
  fontSize: "14px",
  lineHeight: "1.65",
}));
</script>

<template>
  <p :style="textStyle">
    <slot />
  </p>
</template>
