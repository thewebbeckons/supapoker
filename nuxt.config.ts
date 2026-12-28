// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2026-06-14",
  devtools: { enabled: true },
  modules: ["@nuxt/ui"],
  // Everything is behind sign-in, so there is nothing to render on the server.
  // The Worker only serves the API.
  ssr: false,
  css: ["~/assets/css/main.css"],
  ui: {
    colorMode: false,
  },
  // Ship the icons with the app instead of fetching them from a public API.
  icon: {
    clientBundle: { scan: { globInclude: ["app/**/*.{vue,ts}", "shared/**/*.ts"] }, sizeLimitKb: 512 },
    serverBundle: { collections: ["lucide"] },
  },
  nitro: {
    preset: "cloudflare_module",
    entry: "./cloudflare-entry.ts",
    // `wrangler.jsonc` is the only Wrangler config; don't generate a second one.
    cloudflare: { deployConfig: false },
  },
  app: {
    head: {
      title: "SupaPoker",
      htmlAttrs: { lang: "en", class: "dark" },
      meta: [
        { name: "color-scheme", content: "dark" },
        { name: "theme-color", content: "#08080a" },
        { name: "robots", content: "noindex" },
      ],
      link: [
        { rel: "icon", type: "image/x-icon", href: "/favicon.ico", sizes: "16x16 32x32 48x48" },
        { rel: "icon", type: "image/svg+xml", href: "/logo.svg" },
      ],
    },
  },
});
