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

export function useInsightFlare(): InsightFlareApi {
  const { proxy } = useScript<InsightFlareApi>({
    src: INSIGHTFLARE_SCRIPT_URL,
    defer: true,
  }, {
    // This endpoint issues a short-lived collection token and derives the
    // collector origin from its own URL, so it must stay on the vendor origin.
    bundle: false,
    trigger: "client",
    use: () => window.insightflare,
  });

  return proxy;
}
