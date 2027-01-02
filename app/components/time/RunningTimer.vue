<script setup lang="ts">
import type { ProjectRef } from "#shared/types/planning";

const { collapsed = false } = defineProps<{ collapsed?: boolean }>();

const { workspace, path } = useWorkspace();
const { data: projects, status: projectsStatus } = useProjectOptions();
const {
  timer,
  busy,
  error,
  formattedElapsed,
  isOverTenHours,
  start,
  stop,
  discard,
} = useTimer();

const pickerOpen = ref(false);
const collapsedPopoverOpen = ref(false);
const search = ref("");
const note = ref("");
const localError = ref<string | null>(null);

const isOtherWorkspace = computed(() =>
  Boolean(timer.value && workspace.value && timer.value.workspace.slug !== workspace.value.slug),
);

const filteredProjects = computed<ProjectRef[]>(() => {
  const query = search.value.trim().toLowerCase();
  if (!query) return projects.value;
  return projects.value.filter(project =>
    project.name.toLowerCase().includes(query) || project.kind.toLowerCase().includes(query),
  );
});

const displayError = computed(() => localError.value ?? error.value);

watch(pickerOpen, (open) => {
  if (!open) {
    search.value = "";
    note.value = "";
    localError.value = null;
  }
});

async function handleStart(project: ProjectRef) {
  localError.value = null;
  try {
    await start({
      projectId: project.id,
      note: note.value.trim() || null,
    });
    pickerOpen.value = false;
  } catch (err) {
    localError.value = apiErrorMessage(err, "Couldn't start the timer.");
  }
}

async function handleStop() {
  localError.value = null;
  try {
    await stop();
    collapsedPopoverOpen.value = false;
  } catch (err) {
    localError.value = apiErrorMessage(err, "Couldn't stop the timer.");
  }
}

async function handleDiscard() {
  localError.value = null;
  try {
    await discard();
    collapsedPopoverOpen.value = false;
  } catch (err) {
    localError.value = apiErrorMessage(err, "Couldn't discard the timer.");
  }
}
</script>

<template>
  <div class="border-t border-default pt-3">
    <!-- Running timer -->
    <template v-if="timer">
      <!-- Collapsed sidebar trigger with popover -->
      <UPopover
        v-if="collapsed"
        v-model:open="collapsedPopoverOpen"
        :content="{ side: 'right', align: 'end', sideOffset: 8 }"
      >
        <UTooltip
          :text="`${timer.project.name} · ${formattedElapsed}`"
          :content="{ side: 'right' }"
        >
          <UButton
            color="neutral"
            variant="outline"
            square
            block
            icon="i-lucide-timer"
            :aria-label="`Running timer: ${timer.project.name}, ${formattedElapsed}`"
            :class="isOverTenHours ? 'border-warning text-warning' : 'border-signal-500/60 text-signal-400'"
          />
        </UTooltip>

        <template #content>
          <div class="w-72 border border-default bg-elevated p-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span
                  class="size-1.5 shrink-0"
                  :class="isOverTenHours ? 'bg-warning' : 'bg-signal-400'"
                  aria-hidden="true"
                />
                <span class="font-mono text-sm font-medium text-highlighted" aria-live="off">
                  {{ formattedElapsed }}
                </span>
              </div>
              <div class="flex items-center gap-1">
                <UButton
                  color="neutral"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-square"
                  label="Stop"
                  :loading="busy"
                  @click="handleStop"
                />
                <UTooltip text="Discard timer">
                  <UButton
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    square
                    icon="i-lucide-trash-2"
                    aria-label="Discard running timer"
                    :disabled="busy"
                    @click="handleDiscard"
                  />
                </UTooltip>
              </div>
            </div>

            <div class="mt-2 space-y-1">
              <p class="truncate text-xs font-medium text-highlighted">
                {{ timer.project.name }}
              </p>
              <p v-if="timer.workItem" class="truncate text-xs text-muted">
                <span class="font-mono text-toned">{{ timer.workItem.ref }}</span>
                <span class="mx-1 text-dimmed">·</span>
                <span>{{ timer.workItem.title }}</span>
              </p>
              <p v-if="timer.note" class="truncate text-xs text-dimmed">
                {{ timer.note }}
              </p>
            </div>

            <div v-if="isOtherWorkspace" class="mt-2 border-t border-default pt-2 text-xs text-muted">
              Running in
              <NuxtLink
                :to="`/w/${timer.workspace.slug}/time`"
                class="text-signal-400 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                @click="collapsedPopoverOpen = false"
              >
                {{ timer.workspace.name }}
              </NuxtLink>
            </div>

            <div v-if="isOverTenHours" class="mt-2 border-t border-default pt-2 text-xs text-warning" role="status">
              <p>Running for over 10 hours. Check if you meant to stop it.</p>
              <div class="mt-2 flex items-center gap-1.5">
                <UButton color="neutral" variant="outline" size="xs" label="Stop now" :loading="busy" @click="handleStop" />
                <UButton color="neutral" variant="ghost" size="xs" label="Discard" :disabled="busy" @click="handleDiscard" />
              </div>
            </div>

            <p v-if="displayError" class="mt-2 text-xs text-error" role="alert">
              {{ displayError }}
            </p>
          </div>
        </template>
      </UPopover>

      <!-- Expanded sidebar widget -->
      <section
        v-else
        aria-label="Running timer"
        class="border border-default bg-elevated p-2.5"
        :class="isOverTenHours ? 'border-l-2 border-l-warning' : 'border-l-2 border-l-signal-500'"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-2">
            <span
              class="size-1.5 shrink-0"
              :class="isOverTenHours ? 'bg-warning' : 'bg-signal-400'"
              aria-hidden="true"
            />
            <span class="font-mono text-sm font-medium text-highlighted" aria-live="off">
              {{ formattedElapsed }}
            </span>
          </div>

          <div class="flex shrink-0 items-center gap-1">
            <UButton
              color="neutral"
              variant="outline"
              size="xs"
              icon="i-lucide-square"
              label="Stop"
              aria-label="Stop running timer"
              :loading="busy"
              @click="handleStop"
            />
            <UTooltip text="Discard timer">
              <UButton
                color="neutral"
                variant="ghost"
                size="xs"
                square
                icon="i-lucide-trash-2"
                aria-label="Discard running timer"
                :disabled="busy"
                @click="handleDiscard"
              />
            </UTooltip>
          </div>
        </div>

        <div class="mt-2 space-y-0.5">
          <p class="truncate text-xs font-medium text-highlighted">
            {{ timer.project.name }}
          </p>
          <p v-if="timer.workItem" class="truncate text-xs text-muted">
            <span class="font-mono text-toned">{{ timer.workItem.ref }}</span>
            <span class="mx-1 text-dimmed">·</span>
            <span>{{ timer.workItem.title }}</span>
          </p>
          <p v-if="timer.note" class="truncate text-xs text-dimmed">
            {{ timer.note }}
          </p>
        </div>

        <p v-if="isOtherWorkspace" class="mt-2 border-t border-default pt-2 text-xs text-muted">
          In
          <NuxtLink
            :to="`/w/${timer.workspace.slug}/time`"
            class="text-signal-400 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
          >
            {{ timer.workspace.name }}
          </NuxtLink>
        </p>

        <div v-if="isOverTenHours" class="mt-2 border-t border-default pt-2 text-xs text-warning" role="status">
          <p>Running for over 10 hours. Check if you meant to stop it.</p>
        </div>

        <p v-if="displayError" class="mt-2 text-xs text-error" role="alert">
          {{ displayError }}
        </p>
      </section>
    </template>

    <!-- Idle state: quiet Start timer trigger opening a small project picker -->
    <UPopover
      v-else
      v-model:open="pickerOpen"
      :content="{ side: collapsed ? 'right' : 'top', align: 'start', sideOffset: 8 }"
    >
      <UTooltip text="Start timer" :disabled="!collapsed" :content="{ side: 'right' }">
        <UButton
          color="neutral"
          variant="ghost"
          block
          :square="collapsed"
          icon="i-lucide-play"
          :label="collapsed ? undefined : 'Start timer'"
          :aria-label="collapsed ? 'Start timer' : undefined"
          :class="collapsed ? 'justify-center text-muted hover:text-highlighted' : 'justify-start text-muted hover:text-highlighted'"
        />
      </UTooltip>

      <template #content>
        <div class="w-72 border border-default bg-elevated p-3">
          <div class="flex items-center justify-between gap-2 pb-2">
            <p class="text-xs font-medium text-highlighted">Start timer</p>
            <span class="text-xs text-dimmed">Pick a project or asset</span>
          </div>

          <div v-if="projectsStatus === 'pending' && !projects.length" class="py-4 text-xs text-muted">
            Loading projects...
          </div>

          <div v-else-if="!projects.length" class="border border-default bg-muted p-3 text-xs text-muted">
            <p>No projects or assets in this workspace yet.</p>
            <NuxtLink
              :to="path('projects')"
              class="mt-1.5 inline-block text-signal-400 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
              @click="pickerOpen = false"
            >
              Go to projects
            </NuxtLink>
          </div>

          <div v-else class="space-y-2">
            <div>
              <label for="sidebar-timer-search" class="sr-only">Filter projects and assets</label>
              <UInput
                id="sidebar-timer-search"
                v-model="search"
                size="xs"
                icon="i-lucide-search"
                placeholder="Filter projects or assets"
                autocomplete="off"
                class="w-full"
              />
            </div>

            <div>
              <label for="sidebar-timer-note" class="sr-only">Optional note</label>
              <UInput
                id="sidebar-timer-note"
                v-model="note"
                size="xs"
                placeholder="Optional note"
                autocomplete="off"
                class="w-full"
              />
            </div>

            <ul
              v-if="filteredProjects.length"
              class="max-h-52 divide-y divide-default overflow-y-auto border border-default bg-muted"
              role="list"
            >
              <li v-for="project in filteredProjects" :key="project.id">
                <button
                  type="button"
                  class="flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-2 text-left text-xs text-default transition-colors hover:bg-elevated hover:text-highlighted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
                  :disabled="busy"
                  @click="handleStart(project)"
                >
                  <span class="flex min-w-0 items-center gap-2">
                    <UIcon
                      :name="project.kind === 'asset' ? 'i-lucide-package' : 'i-lucide-box'"
                      class="size-3.5 shrink-0 text-dimmed"
                      aria-hidden="true"
                    />
                    <span class="truncate">{{ project.name }}</span>
                  </span>
                  <span class="shrink-0 text-[11px] text-dimmed">
                    {{ project.kind === "asset" ? "Asset" : "Project" }}
                  </span>
                </button>
              </li>
            </ul>

            <p v-else class="py-3 text-center text-xs text-muted">
              No matching projects or assets.
            </p>
          </div>

          <p v-if="displayError" class="mt-2 text-xs text-error" role="alert">
            {{ displayError }}
          </p>
        </div>
      </template>
    </UPopover>
  </div>
</template>
