<script setup lang="ts">
const route = useRoute();
const isLandingPage = computed(() => route.path === "/");
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-default text-default">
    <AppHeader :landing="isLandingPage" />
    <main class="flex-1">
      <slot v-if="isLandingPage" />
      <UContainer v-else class="py-8 sm:py-12">
        <slot />
      </UContainer>
    </main>
    <AppFooter :landing="isLandingPage" />
  </div>
</template>
