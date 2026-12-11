export default defineNuxtConfig({
  extends: ["./features/observatory"],
  compatibilityDate: "2026-01-01",
  telemetry: false,
  devtools: { enabled: false },
  modules: ["@nuxt/image"],
  image: {
    domains: ["zos.alipayobjects.com"],
  },
  css: ["~/assets/css/main.css"],
  postcss: {
    plugins: {
      "@tailwindcss/postcss": {},
    },
  },
  routeRules: {
    "/api/layer-snapshot": { swr: 5 },
    "/": { prerender: true },
    "/ssg": { prerender: true },
    "/isr": {
      isr: 10,
      headers: {
        "Cache-Tag": "isr-demo",
      },
    },
    "/revalidate": {
      isr: 60,
      headers: {
        "Cache-Tag": "revalidate-demo, rev-shared, rev-hub",
      },
    },
    "/revalidate/_payload.json": {
      isr: 60,
      headers: {
        "Cache-Tag": "revalidate-demo, rev-shared, rev-hub",
      },
    },
    "/revalidate/alpha/**": {
      isr: 60,
      headers: {
        "Cache-Tag": "rev-shared, rev-group-a, rev-item-alpha, rev-qs",
      },
    },
    "/revalidate/beta/**": {
      isr: 60,
      headers: {
        "Cache-Tag": "rev-shared, rev-group-b, rev-item-beta",
      },
    },
    "/revalidate/control/**": {
      isr: 60,
      headers: {
        "Cache-Tag": "rev-control",
      },
    },
    "/api/revalidate-feed/catalog": {
      isr: 60,
      headers: {
        "Cache-Tag": "rev-shared, rev-group-a, rev-data",
      },
    },
    "/api/revalidate-feed/pricing": {
      isr: 60,
      headers: {
        "Cache-Tag": "rev-shared, rev-group-b, rev-data",
      },
    },
    "/api/revalidate-feed/query": {
      isr: 60,
      headers: {
        "Cache-Tag": "rev-shared, rev-qs, rev-data",
      },
    },
    "/api/revalidate-feed/control": {
      isr: 60,
      headers: {
        "Cache-Tag": "rev-control",
      },
    },
    "/ssr": { ssr: true },
    "/streaming": { ssr: true },
    "/image": { ssr: true },
    "/csr": { ssr: false },
    "/api/**": {
      headers: {
        "x-esa-template": "nuxt-hybrid",
      },
    },
  },
  app: {
    head: {
      title: "ESA Nuxt Hybrid Rendering Template",
      htmlAttrs: { lang: "en" },
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        {
          name: "description",
          content:
            "Hybrid rendering reference template built with Nuxt 4 for Alibaba Cloud ESA Pages.",
        },
      ],
    },
  },
});
