import tailwindcss from '@tailwindcss/vite'

// The member Hub, deployed on its own subdomain (hub.venturebuiltclub.com).
// It sits behind sign-in, so it renders client-side only: no SEO needed and no hydration of per-user state.
export default defineNuxtConfig({
  extends: ['../../packages/ui'],
  compatibilityDate: '2026-12-01',
  ssr: false,
  // The first frame of the shared loader, shown before the app starts (see spa-loading-template.html).
  spaLoadingTemplate: 'spa-loading-template.html',
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  vite: { plugins: [tailwindcss()] },
  // Static hosting (Vercel serves the generated files via vercel.json): always emit .output/public.
  // Without this, Nitro auto-detects Vercel and switches to the vercel-static preset, which emits
  // .vercel/output/static instead and the deploy can't find the output folder.
  nitro: { preset: 'static' },
  // /api/** is forwarded to the eHub API (api/ + backend/ at the repo root). Locally that is `npm run api` on :3010;
  // live, set NUXT_EHUB_API to the deployed API, e.g. https://hub.venturebuiltclub.com/api.
  runtimeConfig: { ehubApi: 'http://localhost:3010/api', public: { siteUrl: 'http://localhost:3300', hubUrl: 'http://localhost:3301' } },
  app: {
    head: {
      title: 'Venture Built Hub',
      htmlAttrs: { lang: 'en' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'robots', content: 'noindex' },
        { name: 'theme-color', content: '#0A1F14' },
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
