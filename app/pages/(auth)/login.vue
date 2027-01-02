<script setup lang="ts">
definePageMeta({ layout: "auth" });
useHead({ title: "Log in · SupaPoker" });

const route = useRoute();
const { user, ready, refresh } = useCurrentUser();
const state = reactive({ email: "", password: "" });
const loading = ref(false);
const error = ref("");

/** Only paths inside the app, never another site. */
const destination = computed(() => {
  const to = route.query.redirectTo;
  return typeof to === "string" && /^\/(?![/\\])/.test(to) && !to.startsWith("/login") ? to : "/";
});

if (!ready.value) await refresh().catch(() => {});
if (user.value) await navigateTo(destination.value, { replace: true });

async function submit() {
  if (loading.value) return;
  loading.value = true;
  error.value = "";
  try {
    const result = await authClient.signIn.email({ email: state.email.trim(), password: state.password });
    if (result.error) {
      error.value = result.error.status === 429
        ? "Too many attempts. Wait a few seconds and try again."
        : result.error.message || "Couldn't log you in. Try again.";
      return;
    }
    await refresh();
    await navigateTo(destination.value);
  } catch {
    error.value = "Couldn't reach the server. Check your connection and try again.";
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <form class="space-y-5" @submit.prevent="submit">
    <h1 class="display text-3xl text-highlighted">Log in</h1>
    <UAlert v-if="error" color="error" variant="subtle" :description="error" role="alert" />
    <UFormField label="Email">
      <UInput v-model="state.email" type="email" name="email" autocomplete="username" required autofocus size="lg" class="w-full" />
    </UFormField>
    <UFormField label="Password">
      <UInput v-model="state.password" type="password" name="password" autocomplete="current-password" required size="lg" class="w-full" />
    </UFormField>
    <UButton type="submit" label="Log in" size="lg" block :loading="loading" />
    <p class="text-sm text-muted">Forgot your password? Ask an admin for a reset link.</p>
  </form>
</template>
