<script setup lang="ts">
const { user, ready } = useCurrentUser();
const posthog = usePostHog();

watch([user, ready], ([currentUser, isReady]) => {
  if (isReady && currentUser && !currentUser.isAnonymous) {
    // Identify by account ID only; display names stay out of analytics.
    posthog?.identify(currentUser.id);
  }
}, { immediate: true });
</script>

<template>
  <UApp :toaster="{ duration: 3500 }">
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
