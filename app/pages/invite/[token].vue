<script setup lang="ts">
import type { WorkspaceRole } from "#shared/utils/planning";

definePageMeta({
  middleware: [
    async (to) => {
      // Redirect before analytics loads. Keep each tab's credential separate.
      if (to.params.token !== "confirm") {
        if (import.meta.client) return navigateTo(to.fullPath, { external: true });
        const key = crypto.randomUUID();
        const cookie = useCookie(`invite-${key}`, {
          httpOnly: true, sameSite: "lax", secure: useRequestURL().protocol === "https:",
          path: "/api/invites", maxAge: 3600,
        });
        const token = String(to.params.token);
        cookie.value = /^[a-f0-9]{64}$/.test(token) ? token : "invalid";
        useResponseHeader("Referrer-Policy").value = "no-referrer";
        useResponseHeader("Cache-Control").value = "no-store";
        return navigateTo({ path: "/invite/confirm", query: { key } }, { replace: true });
      }
    },
    "registered-auth",
  ],
});
useHead({ title: "Workspace invite · SupaPoker", meta: [{ name: "robots", content: "noindex" }] });

const key = String(useRoute().query.key ?? "");
const invite = ref<{ name: string; slug: string; role: WorkspaceRole }>();
const pending = ref(true);
const error = ref("");
const unavailable = ref(false);

async function submit(accept: boolean) {
  pending.value = true;
  error.value = "";
  try {
    invite.value = await $fetch("/api/invites", { method: "POST", body: { key, accept } });
    if (accept && invite.value) {
      await refreshNuxtData("workspaces");
      await navigateTo(`/w/${invite.value.slug}`, { replace: true });
    }
  } catch (cause) {
    const status = (cause as { statusCode?: number }).statusCode;
    unavailable.value = status === 404 || status === 400;
    error.value = unavailable.value
      ? "This invite is no longer available. Ask for a new link."
      : "We couldn't check the invite. Try again.";
  } finally {
    pending.value = false;
  }
}
onMounted(() => submit(false));
</script>

<template>
  <main class="mx-auto max-w-lg space-y-5 px-4 py-16">
    <h1 class="display text-3xl text-highlighted">Workspace invite</h1>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="!invite" role="status">Checking invite…</p>
    <p v-else class="wrap-anywhere">Join <strong>{{ invite.name }}</strong> with the {{ invite.role }} role? If you're already a member, your role stays the same.</p>
    <div class="flex flex-wrap gap-2">
      <UButton v-if="error && !unavailable" label="Try again" @click="submit(false)" />
      <UButton v-else-if="invite && !error" label="Join workspace" :loading="pending" @click="submit(true)" />
      <UButton to="/w" color="neutral" variant="outline" label="Your workspaces" />
    </div>
  </main>
</template>
