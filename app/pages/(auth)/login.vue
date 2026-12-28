<script setup lang="ts">
import * as z from "zod";
import type { AuthFormField, FormSubmitEvent } from "@nuxt/ui";
import { HOME_PATH } from "~/composables/useCurrentUser";

definePageMeta({
  layout: "auth",
});

useHead({ title: "Log in · SupaPoker" });

const route = useRoute();
const toast = useToast();
const loading = ref(false);
const authForm = useTemplateRef<{ state: { password?: string } }>("authForm");
const hasRedirected = ref(false);
const { user, refresh } = useCurrentUser();
const posthog = usePostHog();
const { pending: githubPending, signInWithGithub } = useGithubSignIn("login");
const {
  token: turnstileToken,
  failed: turnstileFailed,
  siteKey: turnstileSiteKey,
  enabled: turnstileEnabled,
  headers: turnstileHeaders,
  waitForToken: waitForTurnstile,
  reset: resetTurnstile,
} = useAuthTurnstile();

const fields: AuthFormField[] = [{
  name: "email",
  type: "email",
  label: "Email",
  placeholder: "Enter your email",
  required: true,
  size: "lg",
}, {
  name: "password",
  label: "Password",
  type: "password",
  placeholder: "Enter your password",
  required: true,
  size: "lg",
}];

const submit = computed(() => ({ label: loading.value ? "Signing in…" : "Log in" }));

const schema = z.object({
  email: z.string({ message: "Please provide your email" }).email("Invalid email"),
  password: z.string().min(1, "Please provide your password"),
});

type Schema = z.output<typeof schema>;

function getQueryRedirectPath(): string | null {
  const redirectTo = route.query.redirectTo;
  if (typeof redirectTo !== "string" || !redirectTo.startsWith("/") || redirectTo.startsWith("//")) {
    return null;
  }

  if (redirectTo === "/login" || redirectTo === "/confirm") {
    return null;
  }

  return redirectTo;
}

function getPostAuthPath(): string {
  return getQueryRedirectPath() ?? HOME_PATH;
}

async function onSubmit(payload: FormSubmitEvent<Schema>) {
  loading.value = true;

  try {
    // The widget here is invisible, so the token can still be in flight on
    // submit. Wait for it rather than sending a request the server will reject.
    if (!await waitForTurnstile()) {
      turnstileFailed.value = true;
      return;
    }

    const result = await authClient.signIn.email({
      email: payload.data.email,
      password: payload.data.password,
      callbackURL: getPostAuthPath(),
      fetchOptions: { headers: turnstileHeaders() },
    });

    if (result.error) {
      toast.add({
        title: "Error",
        description: result.error.message ?? "Unable to sign in.",
        color: "error",
      });
      return;
    }

    await refresh();
    if (user.value) {
      posthog?.identify(user.value.id, { name: user.value.name });
      posthog?.capture("user_logged_in", { method: "email" });
    }
    await navigateTo(getPostAuthPath());
  } catch (error) {
    toast.add({
      title: "Error",
      description: error instanceof Error ? error.message : "Something went wrong",
      color: "error",
    });
  } finally {
    loading.value = false;
    // Turnstile tokens are single-use, so the widget is spent either way.
    resetTurnstile();
  }
}

watch(user, async () => {
  if (user.value && !hasRedirected.value) {
    hasRedirected.value = true;
    await navigateTo(getPostAuthPath());
  }
}, { immediate: true });
</script>

<template>
  <div class="flex flex-col gap-5">
    <UAuthForm
      ref="authForm"
      description="Enter your email and password to continue to your workspaces."
      :fields="fields"
      :schema="schema"
      :submit="submit"
      :loading="loading"
      :ui="{
        root: 'space-y-5',
        header: 'text-left',
        description: 'mt-1.5 text-sm text-muted',
        form: 'space-y-4',
      }"
      @submit="onSubmit"
    >
      <template #title>
        <h1 class="display text-3xl text-highlighted">Log in</h1>
      </template>

      <template #password-hint>
        <ULink to="/forgot-password" class="text-xs text-signal-400 hover:underline">Forgot password?</ULink>
      </template>

      <template #validation>
        <ClientOnly>
          <TurnstileWidget
            v-if="turnstileEnabled"
            ref="turnstileWidget"
            v-model="turnstileToken"
            :site-key="turnstileSiteKey"
            :action="AUTH_TURNSTILE_ACTION"
            appearance="interaction-only"
            @error="turnstileFailed = true"
          />
        </ClientOnly>
        <p v-if="turnstileFailed" class="text-xs text-error">
          The security check could not be completed. Please refresh and try again.
        </p>
      </template>
    </UAuthForm>

    <div class="relative flex items-center gap-3">
      <div class="h-px flex-1 bg-(--ui-border)" aria-hidden="true" />
      <span class="text-xs text-dimmed">or</span>
      <div class="h-px flex-1 bg-(--ui-border)" aria-hidden="true" />
    </div>

    <UButton
      :label="githubPending ? 'Opening GitHub…' : 'Continue with GitHub'"
      icon="i-lucide-github"
      color="neutral"
      variant="outline"
      size="lg"
      block
      :loading="githubPending"
      @click="signInWithGithub(getPostAuthPath())"
    />

    <p class="text-center text-sm text-muted">
      Don't have an account?
      <NuxtLink
        :to="{ path: '/signup', query: { redirectTo: getQueryRedirectPath() || undefined } }"
        class="text-signal-400 hover:underline"
      >
        Sign up
      </NuxtLink>
    </p>

    <!-- Required attribution: the widget above is invisible unless challenged. -->
    <p v-if="turnstileEnabled" class="text-center text-xs text-dimmed">
      Protected by Cloudflare Turnstile —
      <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener" class="underline-offset-2 hover:text-toned hover:underline">Privacy</a>
      and
      <a href="https://www.cloudflare.com/website-terms/" target="_blank" rel="noopener" class="underline-offset-2 hover:text-toned hover:underline">Terms</a>
    </p>
  </div>
</template>
