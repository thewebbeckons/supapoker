<script setup lang="ts">
import { formatDuration } from "#shared/utils/planning";

const props = defineProps<{
  projectId: string | null;
  workItemId?: string | null;
}>();

const { slug, api } = useWorkspace();
const {
  timer,
  busy,
  revision,
  elapsedSeconds,
  formattedElapsed,
  start,
  stop,
} = useTimer();

const loggedSeconds = ref(0);
const loadingSummary = ref(false);
const localError = ref<string | null>(null);

const isRunningForTarget = computed(() => {
  if (!timer.value || timer.value.workspace.slug !== slug.value) return false;
  if (props.workItemId) {
    return timer.value.workItem?.id === props.workItemId;
  }
  return Boolean(props.projectId && timer.value.project.id === props.projectId && !timer.value.workItem);
});

const totalSeconds = computed(() =>
  loggedSeconds.value + (isRunningForTarget.value ? elapsedSeconds.value : 0),
);

const hasOtherRunningTimer = computed(() =>
  Boolean(timer.value && !isRunningForTarget.value),
);

async function fetchSummary() {
  if (!slug.value || (!props.workItemId && !props.projectId)) {
    loggedSeconds.value = 0;
    return;
  }
  loadingSummary.value = true;
  try {
    const query: Record<string, string> = {};
    if (props.workItemId) query.workItemId = props.workItemId;
    else if (props.projectId) query.projectId = props.projectId;

    const data = await $fetch<{ totalSeconds: number; entryCount: number }>(api("time/summary"), { query });
    loggedSeconds.value = data.totalSeconds;
  } catch {
    // Keep last known total if summary briefly fails.
  } finally {
    loadingSummary.value = false;
  }
}

watch(
  [() => slug.value, () => props.workItemId, () => props.projectId, revision],
  () => {
    void fetchSummary();
  },
  { immediate: true },
);

async function handleToggle() {
  localError.value = null;
  try {
    if (isRunningForTarget.value) {
      await stop();
    } else if (props.projectId) {
      await start({
        projectId: props.projectId,
        workItemId: props.workItemId ?? null,
      });
    }
  } catch (err) {
    localError.value = apiErrorMessage(
      err,
      isRunningForTarget.value ? "Couldn't stop the timer." : "Couldn't start the timer.",
    );
  }
}
</script>

<template>
  <div class="space-y-1.5">
    <div class="flex flex-wrap items-center gap-2">
      <template v-if="projectId">
        <UButton
          v-if="isRunningForTarget"
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-square"
          :loading="busy"
          class="border-signal-500/60"
          :aria-label="`Stop timer, ${formattedElapsed} elapsed`"
          @click="handleToggle"
        >
          <span>Stop</span>
          <span class="font-mono text-xs text-signal-400">{{ formattedElapsed }}</span>
        </UButton>

        <UButton
          v-else
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-play"
          label="Start timer"
          :loading="busy"
          :aria-describedby="hasOtherRunningTimer ? 'timer-button-switch-hint' : undefined"
          @click="handleToggle"
        />
      </template>

      <UButton
        v-else
        color="neutral"
        variant="outline"
        size="sm"
        icon="i-lucide-play"
        label="Start timer"
        disabled
        aria-describedby="timer-button-no-project"
      />

      <span class="font-mono text-xs text-muted">
        <template v-if="loadingSummary && totalSeconds === 0">
          Loading...
        </template>
        <template v-else>
          {{ formatDuration(totalSeconds) }} logged
        </template>
      </span>
    </div>

    <p v-if="!projectId" id="timer-button-no-project" class="text-xs text-muted">
      Assign a project to this item before starting a timer.
    </p>
    <p v-else-if="hasOtherRunningTimer" id="timer-button-switch-hint" class="text-xs text-dimmed">
      Starting this will stop your current timer on {{ timer?.project.name }}.
    </p>

    <p v-if="localError" class="text-xs text-error" role="alert">
      {{ localError }}
    </p>
  </div>
</template>
