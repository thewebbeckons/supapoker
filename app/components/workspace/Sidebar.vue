<script setup lang="ts">
import type { DropdownMenuItem, NavigationMenuItem } from "@nuxt/ui";
import type { PipelineCounts } from "~/composables/useWorkspace";

const { collapsed = false } = defineProps<{ collapsed?: boolean }>();

const route = useRoute();
const { workspace, workspaces, can, path } = useWorkspace();
const { isAdmin, signOut } = useCurrentUser();
const { data: counts } = usePipeline();

interface Stage {
  key: string;
  label: string;
  icon: string;
  count?: keyof PipelineCounts;
}

const STAGES: Stage[] = [
  { key: "request", label: "Request", icon: "i-lucide-square-pen" },
  { key: "triage", label: "Triage", icon: "i-lucide-inbox", count: "triage" },
  { key: "backlog", label: "Backlog", icon: "i-lucide-layers", count: "backlog" },
  { key: "planning", label: "Planning poker", icon: "i-lucide-spade", count: "planning" },
  { key: "board", label: "Sprint board", icon: "i-lucide-square-kanban", count: "board" },
  { key: "review", label: "Code review", icon: "i-lucide-git-pull-request", count: "review" },
];

const stages = computed(() => (can("member") ? STAGES : STAGES.slice(0, 1)).map(stage => ({
  ...stage,
  to: path(stage.key),
  active: route.path === path(stage.key),
  total: stage.count ? counts.value?.[stage.count] : undefined,
})));

const tracking = computed<NavigationMenuItem[]>(() => can("member")
  ? [
      { label: "Dashboard", icon: "i-lucide-gauge", to: path(), exact: true },
      { label: "Projects", icon: "i-lucide-box", to: path("projects") },
      { label: "Time", icon: "i-lucide-timer", to: path("time") },
    ]
  : []);

const workspaceMenu = computed<DropdownMenuItem[][]>(() => [
  workspaces.value.map(item => ({
    label: item.name,
    type: "checkbox" as const,
    checked: item.slug === workspace.value?.slug,
    onSelect: () => { void navigateTo(`/w/${item.slug}`); },
  })),
  [
    ...(can("member") ? [{ label: "Workspace settings", icon: "i-lucide-settings", to: path("settings") }] : []),
    { label: "All workspaces", icon: "i-lucide-layout-grid", to: "/" },
    ...(isAdmin.value ? [{ label: "People", icon: "i-lucide-users", to: "/people" }] : []),
    { label: "Account settings", icon: "i-lucide-user", to: "/account" },
    { label: "Log out", icon: "i-lucide-log-out", onSelect: () => { void signOut(); } },
  ],
]);
</script>

<template>
  <div class="flex flex-1 flex-col gap-6">
    <UDropdownMenu :items="workspaceMenu" :content="{ align: 'start' }" :ui="{ content: 'w-60' }">
      <UButton
        color="neutral"
        variant="outline"
        block
        :label="collapsed ? undefined : workspace?.name"
        :icon="collapsed ? 'i-lucide-chevrons-up-down' : undefined"
        :trailing-icon="collapsed ? undefined : 'i-lucide-chevrons-up-down'"
        :aria-label="`Workspace menu: ${workspace?.name ?? ''}`"
        :class="collapsed ? '' : 'justify-between'"
      />
    </UDropdownMenu>

    <UNavigationMenu v-if="tracking.length" :items="tracking" :collapsed="collapsed" orientation="vertical" tooltip />

    <!-- The workflow, drawn as one line that work travels down. -->
    <nav aria-label="Workflow">
      <ol>
        <li v-for="(stage, index) in stages" :key="stage.key" class="relative">
          <span
            v-if="index < stages.length - 1"
            class="absolute top-1/2 h-full w-px bg-(--ui-border-accented)"
            :class="collapsed ? 'left-1/2' : 'left-[1.1875rem]'"
            aria-hidden="true"
          />
          <UTooltip :text="stage.label" :disabled="!collapsed" :content="{ side: 'right' }">
            <NuxtLink
              :to="stage.to"
              :aria-current="stage.active ? 'page' : undefined"
              :aria-label="collapsed ? stage.label : undefined"
              class="group flex h-9 items-center gap-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-primary"
              :class="[
                collapsed ? 'justify-center' : 'px-2.5',
                stage.active ? 'text-highlighted' : 'text-muted hover:text-highlighted',
              ]"
            >
              <span class="relative z-1 bg-default py-1">
                <UIcon :name="stage.icon" class="size-4.5 block" :class="stage.active ? 'text-signal-400' : ''" aria-hidden="true" />
              </span>
              <template v-if="!collapsed">
                <span class="truncate">{{ stage.label }}</span>
                <span v-if="stage.total" class="ms-auto font-mono text-xs text-dimmed" :class="stage.active ? 'text-signal-400' : ''">
                  {{ stage.total }}
                </span>
              </template>
            </NuxtLink>
          </UTooltip>
        </li>
      </ol>
    </nav>

    <TimeRunningTimer v-if="can('member')" :collapsed="collapsed" class="mt-auto" />
  </div>
</template>
