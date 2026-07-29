import { createPostHogDrain } from "evlog/posthog";

/**
 * Production sends wide events to PostHog Logs.
 * Reads NUXT_POSTHOG_API_KEY / NUXT_POSTHOG_HOST (wrangler vars).
 *
 * The send has to be awaited inside the hook: evlog hands the drain hook's
 * promise to waitUntil(), and on Workers anything still buffered once that
 * promise settles dies with the isolate. Do not wrap this in
 * createDrainPipeline() — its batching resolves before the send happens.
 */
const drain = createPostHogDrain({ retries: 2 });

export default defineNitroPlugin((nitroApp) => {
  if (import.meta.dev) return;

  nitroApp.hooks.hook("evlog:drain", drain);
});
