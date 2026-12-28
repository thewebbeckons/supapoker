<script setup lang="ts">
import EmailLayout from "./components/EmailLayout.vue";
import EmailText from "./components/EmailText.vue";
defineProps<{ email: string; organization: string; appUrl: string; actionUrl: string }>();
</script>
<template>
  <EmailLayout
    title="Organization invitation"
    :preview="`Join ${organization} on SupaPoker`"
    action-label="View invitation"
    :action-url="actionUrl"
    :app-url="appUrl"
    :user-email="email"
    note="If you weren't expecting this invitation, you can ignore it."
  >
    <EmailText
      >You've been invited to join {{ organization }} on SupaPoker. Sign in or create an account with
      {{ email }} and verify your address to accept within 14 days.</EmailText
    >
  </EmailLayout>
</template>
