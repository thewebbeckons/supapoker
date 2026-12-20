import type { H3Event } from "h3";
import { PostHog } from "posthog-node";

let client: PostHog | null = null;
let warnedMissingKey = false;

/** Returns the shared PostHog client, or null when no project token is configured. */
export function useServerPostHog(event?: H3Event): PostHog | null {
  if (client) return client;

  const posthogConfig = useRuntimeConfig(event).public.posthog;
  if (!posthogConfig?.publicKey) {
    if (import.meta.dev && !warnedMissingKey) {
      warnedMissingKey = true;
      console.warn(
        "NUXT_PUBLIC_POSTHOG_PROJECT_TOKEN is not configured; server analytics events are skipped.",
      );
    }
    return null;
  }

  client = new PostHog(posthogConfig.publicKey, {
    host: posthogConfig.host,
    flushAt: 1,
    flushInterval: 0,
  });
  return client;
}

interface ServerAnalyticsEvent {
  event: string;
  distinctId: string;
  properties?: Record<string, unknown>;
}

/**
 * Records an analytics event without putting PostHog on the request's critical
 * path. Delivery runs in `waitUntil`, and failures are logged rather than
 * thrown, so an analytics outage never fails a room mutation that has already
 * been committed.
 */
export function captureServerEvent(event: H3Event, payload: ServerAnalyticsEvent) {
  const posthog = useServerPostHog(event);
  if (!posthog) return;

  const distinctId = getHeader(event, "x-posthog-distinct-id") || payload.distinctId;
  const sessionId = getHeader(event, "x-posthog-session-id");

  try {
    posthog.capture({
      distinctId,
      event: payload.event,
      properties: { $session_id: sessionId, ...payload.properties },
    });
  } catch (error) {
    console.error("PostHog capture failed", error);
    return;
  }

  const delivery = posthog.flush().catch((error: unknown) => {
    console.error("PostHog flush failed", error);
  });
  event.waitUntil(delivery);
}
