import type { TimeEntry } from "#shared/types/planning";
import {
  computeElapsedSeconds,
  formatClock,
  formatLocalDate,
  isLongRunningTimer,
} from "~/components/time/-helpers";

export interface RunningTimerWorkspace {
  id: string;
  name: string;
  slug: string;
}

export interface RunningTimer extends TimeEntry {
  workspace: RunningTimerWorkspace;
}

export interface StartTimerInput {
  workspaceSlug?: string;
  projectId: string;
  workItemId?: string | null;
  note?: string | null;
}

const TIMER_CHANNEL_NAME = "supapoker-timer-sync";
const TIMER_STORAGE_KEY = "supapoker-timer-sync-ts";

let clientSyncInitialized = false;
let tickIntervalId: ReturnType<typeof setInterval> | null = null;
let broadcastChannel: BroadcastChannel | null = null;
let inflightRefresh: Promise<void> | null = null;

/**
 * Shared timer state across the sidebar widget, work item panel button, and
 * time tracking page. Derives elapsed duration from `startedAt` and resyncs
 * across tabs and on focus/wake so the clock never drifts.
 */
export function useTimer() {
  const { slug } = useWorkspace();
  const timer = useState<RunningTimer | null>("active-timer", () => null);
  const ready = useState<boolean>("active-timer-ready", () => false);
  const loading = useState<boolean>("active-timer-loading", () => false);
  const busy = useState<boolean>("active-timer-busy", () => false);
  const error = useState<string | null>("active-timer-error", () => null);
  const nowMs = useState<number>("active-timer-now", () => Date.now());
  /** Bumped on start, stop, discard, or manual entry edits so views refresh. */
  const revision = useState<number>("active-timer-revision", () => 0);

  function syncTickLoop() {
    if (!import.meta.client) return;
    if (timer.value && !tickIntervalId) {
      nowMs.value = Date.now();
      tickIntervalId = setInterval(() => {
        nowMs.value = Date.now();
      }, 1000);
    } else if (!timer.value && tickIntervalId) {
      clearInterval(tickIntervalId);
      tickIntervalId = null;
    }
  }

  function broadcastChange() {
    if (!import.meta.client) return;
    try {
      broadcastChannel?.postMessage({ type: "changed", at: Date.now() });
    } catch {
      // Ignore closed channel errors.
    }
    try {
      window.localStorage.setItem(TIMER_STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore storage restrictions.
    }
  }

  async function refresh() {
    if (!import.meta.client) return;
    if (inflightRefresh) return inflightRefresh;

    loading.value = true;
    inflightRefresh = (async () => {
      try {
        const data = await $fetch<{ timer: RunningTimer | null }>("/api/timer");
        timer.value = data.timer;
        nowMs.value = Date.now();
        error.value = null;
      } catch (err) {
        error.value = apiErrorMessage(err, "Couldn't load the running timer.");
      } finally {
        ready.value = true;
        loading.value = false;
        inflightRefresh = null;
        syncTickLoop();
      }
    })();

    return inflightRefresh;
  }

  function notifyChanged() {
    revision.value += 1;
    broadcastChange();
  }

  async function start(input: StartTimerInput) {
    const workspaceSlug = input.workspaceSlug ?? slug.value;
    if (!workspaceSlug) {
      throw new Error("Workspace is required to start a timer.");
    }
    busy.value = true;
    error.value = null;
    try {
      const response = await $fetch<{ timer: RunningTimer; stopped: RunningTimer | null }>("/api/timer/start", {
        method: "POST",
        body: {
          workspaceSlug,
          projectId: input.projectId,
          workItemId: input.workItemId ?? null,
          note: input.note?.trim() || null,
          entryDate: formatLocalDate(new Date()),
        },
      });
      timer.value = response.timer;
      nowMs.value = Date.now();
      ready.value = true;
      syncTickLoop();
      notifyChanged();
      return response;
    } catch (err) {
      const message = apiErrorMessage(err, "Couldn't start the timer.");
      error.value = message;
      throw err;
    } finally {
      busy.value = false;
    }
  }

  async function stop() {
    busy.value = true;
    error.value = null;
    try {
      const response = await $fetch<{ entry: RunningTimer }>("/api/timer/stop", {
        method: "POST",
        body: timer.value ? { id: timer.value.id } : {},
      });
      timer.value = null;
      nowMs.value = Date.now();
      syncTickLoop();
      notifyChanged();
      return response.entry;
    } catch (err) {
      const message = apiErrorMessage(err, "Couldn't stop the timer.");
      error.value = message;
      // Resync in case another tab already stopped or discarded it.
      void refresh();
      throw err;
    } finally {
      busy.value = false;
    }
  }

  async function discard() {
    busy.value = true;
    error.value = null;
    try {
      await $fetch<{ discardedId: string }>("/api/timer/discard", {
        method: "POST",
        body: timer.value ? { id: timer.value.id } : {},
      });
      timer.value = null;
      nowMs.value = Date.now();
      syncTickLoop();
      notifyChanged();
    } catch (err) {
      const message = apiErrorMessage(err, "Couldn't discard the timer.");
      error.value = message;
      void refresh();
      throw err;
    } finally {
      busy.value = false;
    }
  }

  if (import.meta.client) {
    if (!clientSyncInitialized) {
      clientSyncInitialized = true;

      const handleWakeOrFocus = () => {
        if (document.visibilityState === "hidden") return;
        nowMs.value = Date.now();
        void refresh();
      };

      window.addEventListener("focus", handleWakeOrFocus);
      document.addEventListener("visibilitychange", handleWakeOrFocus);
      window.addEventListener("storage", (event) => {
        if (event.key !== TIMER_STORAGE_KEY) return;
        revision.value += 1;
        void refresh();
      });

      if (typeof BroadcastChannel !== "undefined") {
        broadcastChannel = new BroadcastChannel(TIMER_CHANNEL_NAME);
        broadcastChannel.onmessage = () => {
          revision.value += 1;
          void refresh();
        };
      }
    }

    if (!ready.value && !loading.value) {
      void refresh();
    } else {
      syncTickLoop();
    }
  }

  const elapsedSeconds = computed(() =>
    timer.value?.startedAt ? computeElapsedSeconds(timer.value.startedAt, nowMs.value) : 0,
  );
  const formattedElapsed = computed(() => formatClock(elapsedSeconds.value));
  const isOverTenHours = computed(() =>
    Boolean(timer.value?.startedAt && isLongRunningTimer(timer.value.startedAt, nowMs.value)),
  );
  const isRunning = computed(() => Boolean(timer.value));

  return {
    timer: readonly(timer),
    ready: readonly(ready),
    loading: readonly(loading),
    busy: readonly(busy),
    error: readonly(error),
    revision: readonly(revision),
    isRunning,
    elapsedSeconds,
    formattedElapsed,
    isOverTenHours,
    refresh,
    start,
    stop,
    discard,
    notifyChanged,
  };
}
