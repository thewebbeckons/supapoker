<script setup lang="ts">
import EmailLayout from "./components/EmailLayout.vue";
import EmailText from "./components/EmailText.vue";

defineProps<{
  email: string;
  actionUrl: string;
  appUrl: string;
}>();
</script>

<template>
  <EmailLayout
    title="Confirm your account"
    preview="Confirm your email to create your organization and workspace in SupaPoker."
    action-label="Confirm email"
    :action-url="actionUrl"
    :app-url="appUrl"
    :user-email="email"
    note="After confirmation, sign in to name your organization and create your first workspace."
  >
    <EmailText>
      Thanks for joining SupaPoker. Confirm your email to activate your account and set up your
      organization.
    </EmailText>
    <EmailText tone="muted">
      Each workspace brings requests, triage, backlog, planning poker, sprints, and code review
      into one flow.
    </EmailText>
  </EmailLayout>
</template>
