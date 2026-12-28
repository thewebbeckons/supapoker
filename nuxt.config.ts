// https://nuxt.com/docs/api/configuration/nuxt-config
import process from "node:process";

function requireEnv(name: string): string {
  const value = process.env[name];

  if (value === undefined || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export default defineNuxtConfig({
  compatibilityDate: "2026-06-14",
  devtools: {
    enabled: true,
  },
  modules: [
    "@nuxt/ui",
    "@nuxthub/core",
    "@vueuse/nuxt",
    "@nuxt/hints",
    "nuxt-email-renderer",
    "evlog/nuxt",
    "@posthog/nuxt",
  ],
  evlog: {
    env: {
      service: "supapoker",
    },
    transport: {
      enabled: false,
    },
    exclude: [
      "/_nuxt/**",
      "/api/_nuxt_icon/**",
      "/api/_evlog/**",
      "/favicon.ico",
      "/robots.txt",
      // Credential-bearing callbacks: the reset token is a path segment and
      // the verification token a query param, so never record these requests.
      "/api/auth/reset-password/**",
      "/api/auth/verify-email",
      "/api/auth/verify-email/**",
    ],
    redact: {
      paths: [
        "authorization",
        "cookie",
        "set-cookie",
        "password",
        "secret",
        "token",
        "*_token",
        "*Token",
        "email",
        "body",
        "content",
        "room.name",
        "room.description",
        "story.title",
      ],
    },
  },
  $production: {
    evlog: {
      // Browser-only: suppresses client logs in devtools. Server output stays on
      // so Workers Logs keeps a fallback view if the PostHog drain fails.
      console: false,
      sampling: {
        rates: {
          debug: 0,
        },
        keep: [
          { status: 400 },
          { duration: 1000 },
        ],
      },
    },
  },
  ui: {
    colorMode: false,
  },
  css: ["~/assets/css/main.css"],
  hub: {
    db: {
      dialect: "sqlite",
      connection: {
        databaseId: "c1fc4e89-5177-47e8-b82b-2d1439d80425",
      },
    },
    kv: false,
    blob: {
      driver: "cloudflare-r2",
      binding: "BLOB",
      bucketName: "supapoker-avatars",
    },
    cache: false,
  },
  runtimeConfig: {
    betterAuthSecret: requireEnv("BETTER_AUTH_SECRET"),
    githubClientId: requireEnv("GITHUB_CLIENT_ID"),
    githubClientSecret: requireEnv("GITHUB_CLIENT_SECRET"),
    posthog: {
      apiKey: "",
      host: "https://us.i.posthog.com",
    },
    turnstileSecretKey: process.env.TURNSTILE_SECRET_KEY || "",
    maintenanceSecret: process.env.MAINTENANCE_SECRET || "",
    resendApiKey: process.env.RESEND_API_KEY || "",
    emailFrom: process.env.EMAIL_FROM || "SupaPoker <noreply@example.com>",
    public: {
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || "",
      turnstileSiteKey: process.env.NUXT_PUBLIC_TURNSTILE_SITE_KEY || "",
      posthog: {
        publicKey: process.env.NUXT_PUBLIC_POSTHOG_PROJECT_TOKEN || "",
        host: process.env.NUXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
      },
    },
  },
  posthogConfig: {
    publicKey: process.env.NUXT_PUBLIC_POSTHOG_PROJECT_TOKEN || "",
    host: process.env.NUXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
    clientConfig: {
      capture_pageview: true,
      capture_exceptions: true,
      // Strip credentials from captured URLs (e.g. /reset-password?token=…).
      mask_personal_data_properties: true,
      custom_personal_data_properties: ["token", "error"],
      __add_tracing_headers: ["localhost", "supapoker.dev"],
    },
    serverConfig: {
      enableExceptionAutocapture: true,
    },
  },
  nitro: {
    preset: "cloudflare_module",
    entry: "./cloudflare-entry.ts",
  },
  routeRules: {
    // The signed-in app is private and interactive; nothing to index or stream.
    "/w/**": { ssr: false },
    "/o/**": { ssr: false },
    // Standalone rooms were replaced by each workspace's poker table.
    "/rooms": { redirect: "/w" },
    "/rooms/**": { redirect: "/w" },
  },
  app: {
    head: {
      htmlAttrs: {
        class: "dark",
      },
      meta: [
        { name: "color-scheme", content: "dark" },
        { name: "theme-color", content: "#08080a" },
      ],
      link: [
        { rel: "icon", type: "image/x-icon", href: "/favicon.ico", sizes: "16x16 32x32 48x48" },
        { rel: "icon", type: "image/svg+xml", href: "/logo.svg" },
      ],
    },
  },
});
