<script setup lang="ts">
import * as z from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";

const toast = useToast();

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  password: passwordSchema,
});

type PasswordSchema = z.output<typeof changePasswordSchema>;

const passwordState = reactive<PasswordSchema>({
  currentPassword: "",
  password: "",
});

const { passwordStrength, strengthScore, strengthColor } = usePasswordStrength(toRef(passwordState, "password"));

async function onPasswordSubmit(payload: FormSubmitEvent<PasswordSchema>) {
  try {
    const result = await authClient.changePassword({
      currentPassword: payload.data.currentPassword,
      newPassword: payload.data.password,
      revokeOtherSessions: true,
    });

    if (result.error) throw new Error(result.error.message ?? "Unable to update password.");

    toast.add({ title: "Success", description: "Password updated!", color: "success" });
    passwordState.currentPassword = "";
    passwordState.password = "";
  } catch (error: any) {
    toast.add({ title: "Error", description: error.message, color: "error" });
  }
}
</script>

<template>
  <section aria-labelledby="security-heading" class="border border-default bg-muted">
    <div class="border-b border-default bg-elevated px-6 py-4">
      <h2 id="security-heading" class="text-base font-medium text-highlighted">Security</h2>
      <p class="mt-0.5 text-sm text-muted">Update your password and sign out other sessions.</p>
    </div>

    <UForm
      v-slot="{ loading }"
      :schema="changePasswordSchema"
      :state="passwordState"
      class="divide-y divide-default"
      @submit="onPasswordSubmit"
    >
      <div class="space-y-4 px-6 py-5">
        <UFormField label="Current password" name="currentPassword">
          <UInput v-model="passwordState.currentPassword" type="password" icon="i-lucide-lock" class="w-full sm:max-w-sm" />
        </UFormField>

        <UFormField label="New password" name="password">
          <UInput v-model="passwordState.password" type="password" icon="i-lucide-lock" class="w-full sm:max-w-sm" />

          <div
            v-if="passwordState.password"
            class="mt-3 max-w-sm space-y-2.5 border border-default bg-elevated p-3.5"
          >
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
      </div>

      <div class="flex justify-end bg-elevated px-6 py-4">
        <UButton
          type="submit"
          :label="loading ? 'Updating password…' : 'Update password'"
          :loading="loading"
          color="neutral"
          variant="outline"
        />
      </div>
    </UForm>
  </section>
</template>
