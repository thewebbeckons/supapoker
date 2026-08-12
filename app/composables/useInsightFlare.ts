interface InsightFlareEventData {
  [key: string]: unknown;
}

interface InsightFlareApi {
  readonly version: string;
  readonly siteId: string;
  track: (eventName: string, eventData?: InsightFlareEventData) => void;
  trackOnce: (eventName: string, eventData?: InsightFlareEventData) => void;
  identify: (userId: string, user?: { name?: string }) => void;
  setGlobalProperties: (properties: InsightFlareEventData) => void;
  clearGlobalProperties: () => void;
  debug: () => void;
}

declare global {
  interface Window {
    insightflare: InsightFlareApi;
  }
}

const INSIGHTFLARE_SCRIPT_URL = "https://insights.thewebbeckons.ca/script.js?siteId=6894ca0c-90e2-4164-91a1-b5369ef62691";
const INSIGHTFLARE_ORIGIN = "https://insights.thewebbeckons.ca";
const NAVIGATION_TRACKING_TIMEOUT_MS = 200;

function useInsightFlareScript() {
  return useScript<InsightFlareApi>({
    src: INSIGHTFLARE_SCRIPT_URL,
    defer: true,
  }, {
    // This endpoint issues a short-lived collection token and derives the
    // collector origin from its own URL, so it must stay on the vendor origin.
    bundle: false,
    trigger: "client",
    use: () => window.insightflare,
  });
}

export function useInsightFlare(): InsightFlareApi {
  const { proxy } = useInsightFlareScript();

  return proxy;
}

function loadInsightFlareWithTimeout(load: () => Promise<InsightFlareApi>): Promise<InsightFlareApi | undefined> {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(undefined), NAVIGATION_TRACKING_TIMEOUT_MS);

    load().then(
      (api) => {
        clearTimeout(timeout);
        resolve(api);
      },
      () => {
        clearTimeout(timeout);
        resolve(undefined);
      },
    );
  });
}

function isInsightFlareCollectRequest(input: RequestInfo | URL): boolean {
  try {
    const requestUrl = typeof input === "string" || input instanceof URL ? input.toString() : input.url;
    const url = new URL(requestUrl, window.location.href);
    return url.origin === INSIGHTFLARE_ORIGIN && url.pathname === "/collect";
  } catch {
    return false;
  }
}

function trackWithNavigationTransport(api: InsightFlareApi, eventName: string, eventData?: InsightFlareEventData): void {
  // InsightFlare has no public transport option, so upgrade its synchronous
  // collector request only while this navigation-bound event is emitted.
  const originalFetch = window.fetch;
  const navigationFetch: typeof window.fetch = (input, init) => {
    if (!isInsightFlareCollectRequest(input)) {
      return originalFetch.call(window, input, init);
    }

    if (typeof init?.body === "string" && typeof navigator.sendBeacon === "function") {
      try {
        const requestUrl = typeof input === "string" || input instanceof URL ? input.toString() : input.url;
        const queued = navigator.sendBeacon(
          requestUrl,
          new Blob([init.body], { type: "application/json" }),
        );
        if (queued) return Promise.resolve(new Response(null, { status: 202 }));
      } catch {
        // Fall through to a keepalive request when the beacon cannot be queued.
      }
    }

    return originalFetch.call(window, input, { ...init, keepalive: true });
  };

  window.fetch = navigationFetch;
  try {
    api.track(eventName, eventData);
  } finally {
    if (window.fetch === navigationFetch) window.fetch = originalFetch;
  }
}

export function useInsightFlareNavigationTracker() {
  const { proxy, load } = useInsightFlareScript();

  return async function trackBeforeNavigation(eventName: string, eventData?: InsightFlareEventData): Promise<void> {
    try {
      const api = await loadInsightFlareWithTimeout(load);
      if (api) {
        trackWithNavigationTransport(api, eventName, eventData);
      } else {
        // Preserve the event in Nuxt Scripts' proxy queue if loading times out.
        proxy.track(eventName, eventData);
      }
    } catch {
      // Analytics is best-effort and must never block navigation.
    }
  };
}
