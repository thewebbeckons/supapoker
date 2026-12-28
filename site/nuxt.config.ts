export default defineNuxtConfig({
  compatibilityDate: "2026-06-14",
  modules: ["@nuxt/ui"],
  ui: {
    colorMode: false,
  },
  icon: {
    clientBundle: {
      scan: true,
    },
  },
  css: ["~/assets/css/main.css"],
  app: {
    head: {
      htmlAttrs: {
        class: "dark",
        lang: "en",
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
