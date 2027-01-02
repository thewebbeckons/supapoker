<script setup lang="ts">
import * as z from "zod";
import type { FormSubmitEvent } from "@nuxt/ui";

const { user } = useCurrentUser();
const toast = useToast();
const isMounted = ref(false);

const profileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.email(),
  avatar: z.any().optional(),
});

type ProfileSchema = z.output<typeof profileSchema>;

const profileState = reactive<ProfileSchema>({
  name: "",
  email: "",
});
const avatarUrl = ref<string | null>(null);

const { data: profile } = await useProfile();

watch(profile, (newProfile) => {
  if (newProfile) {
    profileState.name = newProfile.name;
    profileState.email = newProfile.email;
    avatarUrl.value = newProfile.avatar;
  }
}, { immediate: true });

function syncEmailFromUser() {
  profileState.email = user.value?.email || "";
}

watch(user, () => {
  if (!isMounted.value) return;
  syncEmailFromUser();
});

onMounted(() => {
  isMounted.value = true;
  syncEmailFromUser();
});

async function onProfileSubmit(payload: FormSubmitEvent<ProfileSchema>) {
  try {
    if (!user.value) return;

    const updatedProfile = await $fetch<UserProfile>("/api/profile", {
      method: "PATCH",
      body: {
        name: payload.data.name,
      },
    });

    profile.value = updatedProfile;
    toast.add({ title: "Success", description: "Profile updated!", color: "success" });
  } catch (error: any) {
    toast.add({ title: "Error", description: error?.data?.message ?? error.message, color: "error" });
  }
}

function onAvatarUpdate(url: string | null) {
  avatarUrl.value = url;
  if (profile.value) {
    profile.value = { ...profile.value, avatar: url };
  }
}
</script>

<template>
  <section aria-labelledby="profile-heading" class="border border-default bg-muted">
    <div class="border-b border-default bg-elevated px-6 py-4">
      <h2 id="profile-heading" class="text-base font-medium text-highlighted">Profile</h2>
      <p class="mt-0.5 text-sm text-muted">Update your personal information.</p>
    </div>

    <UForm
      v-slot="{ loading }"
      :schema="profileSchema"
      :state="profileState"
      class="divide-y divide-default text-sm"
      @submit="onProfileSubmit"
    >
      <div class="px-6 py-5">
        <UFormField
          name="name"
          label="Name"
          description="What you want others to call you."
          required
          class="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"
        >
          <UInput v-model="profileState.name" autocomplete="off" trailing-icon="i-lucide-user" class="w-full sm:w-64" />
        </UFormField>
      </div>

      <div class="px-6 py-5">
        <UFormField
          name="email"
          label="Email"
          description="Your account email address."
          class="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"
        >
          <UInput v-model="profileState.email" variant="subtle" autocomplete="off" trailing-icon="i-lucide-at-sign" disabled class="w-full sm:w-64" />
        </UFormField>
      </div>

      <div class="px-6 py-5">
        <UFormField
          name="avatar"
          label="Avatar"
          description="JPG, GIF, WebP, or PNG up to 10MB. Images are resized before upload."
          class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
        >
          <AccountAvatarUpload :model-value="avatarUrl" :name="profileState.name" @update:model-value="onAvatarUpdate" />
        </UFormField>
      </div>

      <div class="flex justify-end bg-elevated px-6 py-4">
        <UButton
          type="submit"
          :label="loading ? 'Saving changes…' : 'Save changes'"
          :loading="loading"
          color="primary"
        />
      </div>
    </UForm>
  </section>
</template>
