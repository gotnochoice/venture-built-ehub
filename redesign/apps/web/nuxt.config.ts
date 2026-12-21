import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  extends: ['../../packages/ui'],
  // Public URLs of the two apps. Set NUXT_PUBLIC_SITE_URL / NUXT_PUBLIC_HUB_URL per environment;
  // the production build pins them in redesign/vercel.json.
  runtimeConfig: { public: { siteUrl: 'http://localhost:3300', hubUrl: 'http://localhost:3301' } },
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  // Community lives on the Join Us page. /apply/club has its own page now (pages/apply/club.vue).
  routeRules: { '/community': { redirect: '/join-us#community' } },
  nitro: { preset: 'static' },
  vite: { plugins: [tailwindcss()] },
  app: {
    head: {
      title: 'Venture Built | Build Beyond What You Imagine',
      htmlAttrs: { lang: 'en' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Venture Built is an ecosystem discovering exceptional student talent and equipping them to build category-defining products. Free to join. No fees. No equity.' },
        { name: 'theme-color', content: '#014C2A' },
      ],
      link: [
        { rel: 'icon', type: 'image/png', href: '/vb-icon.png' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&family=Caveat:wght@500;700&family=Geist+Mono:wght@400;500&display=swap' },
      ],
    },
  },
})
