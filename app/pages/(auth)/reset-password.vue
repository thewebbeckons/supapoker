<script setup lang="ts">
import * as z from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";

definePageMeta({
  layout: "auth",
});

useHead({ title: "Reset password · SupaPoker" });

const toast = useToast();
const route = useRoute();

const schema = z.object({
  password: passwordSchema,
});

type Schema = z.output<typeof schema>;

const state = reactive<Schema>({
  password: "",
});

const { passwordStrength, strengthScore, strengthColor } = usePasswordStrength(toRef(state, "password"));

// better-auth redirects here with `?token=…`, or with `?error=INVALID_TOKEN`
// when the link is expired or already used.
const token = computed(() => typeof route.query.token === "string" ? route.query.token : "");
const isLinkInvalid = computed(() => !token.value || Boolean(route.query.error));

async function onSubmit(payload: FormSubmitEvent<Schema>) {
  if (isLinkInvalid.value) return;
  const result = await authClient.resetPassword({
    newPassword: payload.data.password,
    token: token.value,
  });

  if (result.error) {
    toast.add({
      title: "Error",
      description: result.error.message ?? "Unable to update password.",
      color: "error",
    });
  } else {
    toast.add({
      title: "Success",
      description: "Your password has been updated. Sign in with your new password.",
      color: "success",
    });
    // Resetting a password does not create a session.
    await navigateTo("/login");
  }
}
</script>

<template>
  <div class="flex w-full flex-col gap-5">
    <div class="space-y-2">
      <h1 class="display text-3xl text-highlighted">Reset password</h1>
      <p class="text-sm leading-relaxed text-muted">
        {{ isLinkInvalid ? "This reset link is invalid or has expired." : "Enter your new password." }}
      </p>
    </div>

    <div v-if="isLinkInvalid" class="flex flex-col gap-2">
      <UButton to="/forgot-password" size="lg" block color="primary" label="Send a new reset link" />
      <UButton to="/login" size="lg" block color="neutral" variant="outline" label="Back to log in" />
    </div>

    <UForm v-else v-slot="{ loading }" :schema="schema" :state="state" class="flex flex-col gap-4" @submit="onSubmit">
      <UFormField label="New password" name="password" required>
        <UInput v-model="state.password" size="lg" type="password" placeholder="Enter your new password" icon="i-lucide-lock" class="w-full" />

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

      <UButton
        type="submit"
        size="lg"
        block
        :label="loading ? 'Updating password…' : 'Update password'"
        :loading="loading"
        color="primary"
      />
    </UForm>
  </div>
</template>
