<script lang="ts" setup>
import { HOME_PATH } from "~/composables/useCurrentUser";

const { landing = false } = defineProps<{ landing?: boolean }>();
const { user, loggedIn, signOut } = useCurrentUser();
const posthog = usePostHog();
const isMounted = ref(false);

onMounted(() => {
  isMounted.value = true;
});

async function logout() {
  posthog?.capture("user_logged_out");
  posthog?.reset();
  await signOut();
  await navigateTo("/");
}

const items = [
  {
    label: "Workspaces",
    icon: "i-lucide-square-kanban",
    to: HOME_PATH,
  },
];

const { data: profile } = useProfile();

const userName = computed(
  () =>
    profile.value?.name || user.value?.name || user.value?.email || "Account",
);
const userEmail = computed(
  () => profile.value?.email || user.value?.email || "",
);
const userAvatar = computed(() => ({
  src: profile.value?.avatar || user.value?.image || undefined,
  alt: userName.value,
}));

const userMenuItems = computed(() => [
  [
    {
      label: "Workspaces",
      icon: "i-lucide-square-kanban",
      to: HOME_PATH,
    },
    {
      label: "Account settings",
      icon: "i-lucide-settings",
      to: "/account",
    },
  ],
  [
    {
      label: "Log out",
      icon: "i-lucide-log-out",
      color: "error" as const,
      onSelect: logout,
    },
  ],
]);
</script>

<template>
  <UHeader
    :to="isMounted && loggedIn ? HOME_PATH : '/'"
    :ui="{
      root: 'border-b border-default bg-default/90 backdrop-blur',
      container: landing ? 'max-w-[75rem] px-4 sm:px-6 lg:px-8' : undefined,
      center: 'hidden sm:flex',
      toggle: 'sm:hidden',
      content: 'sm:hidden bg-default',
      overlay: 'sm:hidden',
    }"
  >
    <template #title>
      <span class="flex items-center gap-2.5 text-base font-medium tracking-[-0.02em] text-highlighted">
        <img
          src="/logo.svg"
          alt=""
          class="size-6"
          aria-hidden="true"
        >
        <span>SupaPoker</span>
      </span>
    </template>

    <UNavigationMenu
      v-if="isMounted && loggedIn"
      :items="items"
      class="hidden sm:flex"
    />

    <template #right>
      <div
        v-if="!isMounted"
        class="hidden h-9 items-center gap-2 sm:flex"
        aria-hidden="true"
      >
        <USkeleton class="h-8 w-16" />
        <USkeleton class="h-8 w-20" />
      </div>
      <div
        v-else-if="!loggedIn"
        class="hidden items-center gap-2 sm:flex"
      >
        <UButton
          label="Log in"
          to="/login"
          variant="ghost"
          color="neutral"
          size="sm"
        />
        <UButton
          label="Sign up"
          to="/signup"
          :variant="landing ? 'outline' : 'solid'"
          :color="landing ? 'neutral' : 'primary'"
          size="sm"
        />
      </div>
      <UDropdownMenu
        v-else
        :items="userMenuItems"
        :content="{ align: 'end', side: 'bottom', sideOffset: 8 }"
        class="hidden sm:block"
        :ui="{ content: 'w-64', item: 'h-9' }"
      >
        <UButton
          color="neutral"
          variant="ghost"
          class="h-9 gap-2 px-2"
          aria-label="Account menu"
        >
          <UAvatar
            :src="userAvatar.src"
            :alt="userAvatar.alt"
            size="xs"
          />
          <span class="max-w-32 truncate text-sm text-toned">{{ userName }}</span>
          <UIcon name="i-lucide-chevron-down" class="size-3.5 text-dimmed" aria-hidden="true" />
        </UButton>

        <template #content-top>
          <div class="px-2 py-2">
            <UUser
              :name="userName"
              :description="userEmail"
              :avatar="userAvatar"
              size="sm"
            />
          </div>
          <USeparator />
        </template>
      </UDropdownMenu>
    </template>

    <template #body>
      <div class="flex min-h-[calc(100dvh-6rem)] flex-col gap-4">
        <div
          v-if="!isMounted"
          class="grid gap-2"
          aria-hidden="true"
        >
          <USkeleton class="h-10 w-full" />
          <USkeleton class="h-10 w-full" />
        </div>
        <div
          v-else-if="!loggedIn"
          class="grid gap-2"
        >
          <UButton
            label="Log in"
            to="/login"
            variant="outline"
            color="neutral"
            block
          />
          <UButton
            label="Create your account"
            to="/signup"
            color="primary"
            block
          />
        </div>
        <div
          v-else
          class="flex flex-1 flex-col gap-3"
        >
          <UUser
            :name="userName"
            :description="userEmail"
            :avatar="userAvatar"
            size="md"
            class="border-b border-default px-1 pb-3"
          />
          <UNavigationMenu
            :items="items"
            orientation="vertical"
            class="w-full"
          />
          <UButton
            label="Account settings"
            icon="i-lucide-settings"
            to="/account"
            color="neutral"
            variant="ghost"
            block
            class="justify-start"
          />
          <UButton
            label="Log out"
            icon="i-lucide-log-out"
            color="error"
            variant="ghost"
            block
            class="mt-auto justify-start"
            @click="logout"
          />
        </div>
      </div>
    </template>
  </UHeader>
</template>
