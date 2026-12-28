<script setup lang="ts">
definePageMeta({
  middleware: ["registered-auth"],
});

useHead({ title: "Account settings · SupaPoker" });

const { user } = useCurrentUser();
</script>

<template>
  <div class="mx-auto max-w-2xl space-y-8 py-4 sm:py-8">
    <header class="space-y-2 border-b border-default pb-6">
      <h1 class="display text-4xl text-highlighted">Account settings</h1>
      <p class="text-sm text-muted">
        Manage your profile details, avatar, and password.
      </p>
    </header>

    <AccountProfile />

    <AccountPasswordChange v-if="user" />
  </div>
</template>
