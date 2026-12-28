<script setup lang="ts">
import * as z from "zod";

definePageMeta({ layout: "auth" });
useHead({ title: "Choose a new password · SupaPoker" });

const token = useLinkToken();
const schema = z.object({ password: passwordSchema });
const state = reactive({ password: "" });
const error = ref("");
const toast = useToast();

async function submit() {
  error.value = "";
  const result = await authClient.resetPassword({ newPassword: state.password, token: token.value });
  if (result.error) {
    error.value = result.error.code === "INVALID_TOKEN"
      ? "This link has expired or was already used. Ask an admin for a new one."
      : result.error.message || "Couldn't change your password. Try again.";
    return;
  }
  toast.add({ title: "Password changed. Log in with your new one.", color: "success" });
  await navigateTo("/login");
}
</script>

<template>
  <div class="space-y-5">
    <h1 class="display text-3xl text-highlighted">Choose a new password</h1>
    <template v-if="!token">
      <p class="text-sm text-muted">This link is incomplete. Copy the whole link, or ask an admin for a new one.</p>
      <UButton to="/login" label="Go to log in" color="neutral" variant="outline" block />
    </template>
    <UForm v-else v-slot="{ loading }" :schema="schema" :state="state" class="space-y-5" @submit="submit">
      <UAlert v-if="error" color="error" variant="subtle" :description="error" role="alert" />
      <AccountPasswordField v-model="state.password" label="New password" />
      <UButton type="submit" label="Change password" size="lg" block :loading="loading" />
    </UForm>
  </div>
</template>
