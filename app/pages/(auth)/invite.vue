<script setup lang="ts">
import * as z from "zod";

definePageMeta({ layout: "auth" });
useHead({ title: "Create your account · SupaPoker" });

const token = useLinkToken();
const { user, ready, refresh, signOut } = useCurrentUser();
const { data: invite, error: inviteError, status } = useAsyncData(
  "invite",
  () => $fetch("/api/invites/open", { method: "POST", body: { token: token.value } }),
);

const schema = z.object({
  name: z.string().trim().min(2, "Use at least 2 characters").max(80),
  password: passwordSchema,
});
const state = reactive({ name: "", password: "" });
const error = ref("");

if (!ready.value) await refresh().catch(() => {});

async function submit() {
  error.value = "";
  try {
    const { email } = await $fetch("/api/invites/accept", { method: "POST", body: { token: token.value, ...state } });
    const result = await authClient.signIn.email({ email, password: state.password });
    if (!result.error) await refresh();
    await navigateTo(result.error ? "/login" : "/");
  } catch (cause) {
    error.value = apiErrorMessage(cause, "Couldn't create your account. Try again.");
  }
}
</script>

<template>
  <div class="space-y-5">
    <template v-if="user">
      <h1 class="display text-3xl text-highlighted">You're already logged in</h1>
      <p class="text-sm text-muted">You're using {{ user.email }}. Log out, then open the invite link again to create another account.</p>
      <div class="flex gap-2">
        <UButton to="/" label="Go to workspaces" />
        <UButton label="Log out" color="neutral" variant="outline" @click="signOut" />
      </div>
    </template>
    <p v-else-if="status === 'pending'" role="status" class="text-sm text-muted">Checking your invite…</p>
    <template v-else-if="inviteError || !invite">
      <h1 class="display text-3xl text-highlighted">This invite doesn't work</h1>
      <p class="text-sm text-muted">{{ apiErrorMessage(inviteError, "Couldn't check the invite. Open the link again.") }}</p>
      <UButton to="/login" label="Go to log in" color="neutral" variant="outline" block />
    </template>
    <UForm v-else v-slot="{ loading }" :schema="schema" :state="state" class="space-y-5" @submit="submit">
      <div class="space-y-2">
        <h1 class="display text-3xl text-highlighted wrap-anywhere">Join {{ invite.organizationName ?? "SupaPoker" }}</h1>
        <p class="text-sm text-muted wrap-anywhere">Your account will use {{ invite.email }}.</p>
      </div>
      <UAlert v-if="error" color="error" variant="subtle" :description="error" role="alert" />
      <!-- Lets password managers save the right username. -->
      <input type="email" name="email" :value="invite.email" autocomplete="username" hidden readonly>
      <UFormField label="Your name" name="name" required>
        <UInput v-model="state.name" autocomplete="name" size="lg" class="w-full" />
      </UFormField>
      <AccountPasswordField v-model="state.password" />
      <UButton type="submit" label="Create account" size="lg" block :loading="loading" />
    </UForm>
  </div>
</template>
