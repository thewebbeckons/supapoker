// https://nuxt.com/docs/api/configuration/nuxt-config
import process from "node:process";

function requireEnv(name: string): string {
  const value = process.env[name];

  if (value === undefined || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

const posthogHost = process.env.NUXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";
const posthogOrigin = new URL(posthogHost).origin;
const posthogAssetOrigin = posthogOrigin === "https://us.i.posthog.com"
  ? "https://us-assets.i.posthog.com"
  : posthogOrigin === "https://eu.i.posthog.com"
    ? "https://eu-assets.i.posthog.com"
    : posthogOrigin;
const posthogCspOrigins = [...new Set([posthogOrigin, posthogAssetOrigin])];

export default defineNuxtConfig({
  compatibilityDate: "2026-06-14",
  devtools: {
    enabled: true,
  },
  modules: [
    "nuxt-security",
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
  security: {
    headers: {
      // Turnstile is a cross-origin iframe, so cross-origin isolation cannot be
      // enabled without making the challenge dependent on its response headers.
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: {
        "default-src": ["'none'"],
        "base-uri": ["'none'"],
        "connect-src": [
          "'self'",
          process.env.NODE_ENV === "development" ? "ws:" : "wss:",
          ...posthogCspOrigins,
        ],
        "font-src": ["'self'", "data:"],
        "form-action": ["'self'"],
        "frame-ancestors": ["'none'"],
        "frame-src": ["https://challenges.cloudflare.com"],
        "img-src": [
          "'self'",
          "blob:",
          "data:",
          "https://api.dicebear.com",
          "https://avatars.githubusercontent.com",
        ],
        "manifest-src": ["'self'"],
        "media-src": ["'self'"],
        "object-src": ["'none'"],
        "script-src": [
          "'self'",
          "'unsafe-inline'",
          "'strict-dynamic'",
          "'nonce-{{nonce}}'",
          "https://challenges.cloudflare.com",
          ...posthogCspOrigins,
        ],
        "script-src-attr": ["'none'"],
        // Vue uses inline style bindings for dynamic room UI state.
        "style-src": ["'self'", "'unsafe-inline'"],
        "worker-src": ["'self'", "blob:"],
        "upgrade-insecure-requests": process.env.NODE_ENV === "production",
      },
      referrerPolicy: "strict-origin-when-cross-origin",
      xFrameOptions: "DENY",
    },
    // Existing APIs already enforce their own request constraints. Keep this
    // module focused on browser response hardening to avoid changing API behavior.
    requestSizeLimiter: false,
    rateLimiter: false,
    xssValidator: false,
    corsHandler: false,
    allowedMethodsRestricter: false,
    removeLoggers: false,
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
        host: posthogHost,
      },
    },
  },
  posthogConfig: {
    publicKey: process.env.NUXT_PUBLIC_POSTHOG_PROJECT_TOKEN || "",
    host: posthogHost,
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
    // Disable SSR for rooms to avoid hydration mismatches with real-time features
    "/rooms/**": { ssr: false },
  },
  app: {
    head: {
      htmlAttrs: {
        class: "dark",
      },
      meta: [
        { name: "color-scheme", content: "dark" },
        { name: "theme-color", content: "#09090b" },
      ],
      link: [
        { rel: "icon", type: "image/x-icon", href: "/favicon.ico", sizes: "16x16 32x32 48x48" },
        { rel: "icon", type: "image/svg+xml", href: "/logo.svg" },
      ],
    },
  },
});
