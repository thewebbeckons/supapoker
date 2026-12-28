<script setup lang="ts">
import * as z from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";
import { HOME_PATH } from "~/composables/useCurrentUser";

definePageMeta({
  layout: "auth",
});

useHead({ title: "Create your account · SupaPoker" });

const route = useRoute();
const toast = useToast();
const submittedEmail = ref("");
const posthog = usePostHog();
const { pending: githubPending, signInWithGithub } = useGithubSignIn("signup");
const {
  token: turnstileToken,
  failed: turnstileFailed,
  siteKey: turnstileSiteKey,
  enabled: turnstileEnabled,
  solved: turnstileSolved,
  headers: turnstileHeaders,
  reset: resetTurnstile,
} = useAuthTurnstile();

const onboardingSteps = [
  "Confirm your email",
  "Name your organization",
  "Create a workspace",
];

function getPostAuthPath() {
  const redirectTo = route.query.redirectTo;
  if (typeof redirectTo !== "string" || !redirectTo.startsWith("/") || redirectTo.startsWith("//")) {
    return HOME_PATH;
  }
  if (redirectTo === "/login" || redirectTo === "/confirm") {
    return HOME_PATH;
  }
  return redirectTo;
}

const schema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.email("Invalid email"),
  password: passwordSchema,
});

type Schema = z.output<typeof schema>;

const state = reactive<Schema>({
  name: "",
  email: "",
  password: "",
});

const { passwordStrength, strengthScore, strengthColor } = usePasswordStrength(toRef(state, "password"));

async function onSubmit(payload: FormSubmitEvent<Schema>) {
  submittedEmail.value = "";

  let result: Awaited<ReturnType<typeof authClient.signUp.email>>;
  try {
    result = await authClient.signUp.email({
      email: payload.data.email,
      password: payload.data.password,
      name: payload.data.name,
      callbackURL: getPostAuthPath(),
      fetchOptions: { headers: turnstileHeaders() },
    });
  } finally {
    // Turnstile tokens are single-use, so the widget is spent either way.
    resetTurnstile();
  }

  if (result.error) {
    toast.add({
      title: "Error",
      description: result.error.message ?? "Unable to create account.",
      color: "error",
    });
    return;
  }

  submittedEmail.value = payload.data.email;
  state.password = "";
  posthog?.capture("user_signed_up", { method: "email" });

  toast.add({
    title: "Check your email",
    description: "We sent you a confirmation link to finish creating your account.",
    color: "success",
  });
}

onUnmounted(() => {
  state.name = "";
  state.email = "";
  state.password = "";
  submittedEmail.value = "";
});
</script>

<template>
  <div class="flex w-full flex-col gap-5">
    <div v-if="submittedEmail" class="space-y-6">
      <div class="flex size-10 items-center justify-center border border-default bg-elevated text-signal-400">
        <UIcon name="i-lucide-mail-check" class="size-5" aria-hidden="true" />
      </div>

      <div class="space-y-2">
        <h1 class="display text-3xl text-highlighted">Confirm your email</h1>
        <p class="text-sm leading-relaxed text-muted">
          We sent a confirmation link to <span class="font-mono text-highlighted">{{ submittedEmail }}</span>.
          Open it to activate your account, then sign in to name your organization and create a workspace.
        </p>
      </div>

      <div class="flex flex-col gap-2">
        <UButton
          label="Go to log in"
          icon="i-lucide-log-in"
          color="primary"
          size="lg"
          block
          :to="{ path: '/login', query: { redirectTo: getPostAuthPath() } }"
        />
        <UButton
          label="Use a different email"
          icon="i-lucide-pencil"
          color="neutral"
          variant="outline"
          size="lg"
          block
          @click="submittedEmail = ''"
        />
      </div>
    </div>

    <template v-else>
      <div class="space-y-2">
        <h1 class="display text-3xl text-highlighted">Create your account</h1>
        <p class="text-sm leading-relaxed text-muted">
          Start with an account, then set up your organization and first team workspace.
        </p>
      </div>

      <ol class="grid grid-cols-1 gap-1.5 border border-default bg-elevated p-3 text-xs sm:grid-cols-3" aria-label="What happens next">
        <li v-for="(stepLabel, index) in onboardingSteps" :key="stepLabel" class="flex items-baseline gap-2 sm:flex-col sm:gap-1">
          <span class="font-mono text-[11px] text-signal-400">0{{ index + 1 }}</span>
          <span class="text-toned">{{ stepLabel }}</span>
        </li>
      </ol>

      <UForm v-slot="{ loading }" :schema="schema" :state="state" class="flex flex-col gap-4" @submit="onSubmit">
        <UFormField label="Name" name="name" required>
          <UInput v-model="state.name" size="lg" placeholder="Enter your name" icon="i-lucide-user" class="w-full" />
        </UFormField>

        <UFormField label="Email" name="email" required>
          <UInput v-model="state.email" size="lg" type="email" placeholder="Enter your email" icon="i-lucide-mail" class="w-full" />
        </UFormField>

        <UFormField label="Password" name="password" required>
          <UInput v-model="state.password" size="lg" type="password" placeholder="Enter your password" icon="i-lucide-lock" class="w-full" />

          <div class="mt-3 space-y-2.5 border border-default bg-elevated p-3.5">
            <div class="flex items-center justify-between text-xs">
              <span class="font-medium text-toned">Password strength</span>
              <span class="font-mono text-dimmed">{{ strengthScore }}/5</span>
            </div>
            <UProgress :model-value="strengthScore" :max="5" :color="strengthColor" size="xs" />
            <div class="grid grid-cols-2 gap-1.5 text-xs">
              <div
                v-for="(req, index) in passwordStrength"
                :key="index"
                class="flex items-center gap-1.5"
                :class="req.met ? 'text-success' : 'text-dimmed'"
              >
                <UIcon :name="req.met ? 'i-lucide-check' : 'i-lucide-circle'" class="size-3 shrink-0" aria-hidden="true" />
                <span>{{ req.label }}</span>
              </div>
            </div>
          </div>
        </UFormField>

        <ClientOnly>
          <TurnstileWidget
            v-if="turnstileEnabled"
            ref="turnstileWidget"
            v-model="turnstileToken"
            :site-key="turnstileSiteKey"
            :action="AUTH_TURNSTILE_ACTION"
            @error="turnstileFailed = true"
          />
        </ClientOnly>
        <p v-if="turnstileFailed" class="text-xs text-error">
          The security check could not load. Please refresh and try again.
        </p>

        <UButton
          type="submit"
          size="lg"
          block
          :label="loading ? 'Creating account…' : 'Create account'"
          color="primary"
          :loading="loading"
          :disabled="!turnstileSolved || loading"
        />
      </UForm>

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
        Already have an account?
        <NuxtLink
          :to="{ path: '/login', query: { redirectTo: getPostAuthPath() } }"
          class="text-signal-400 hover:underline"
        >
          Log in
        </NuxtLink>
      </p>
    </template>
  </div>
</template>
