import { fileURLToPath } from 'node:url'

// Shared Nuxt layer for every Venture Built app: brand components, the logo, shared content.
// Apps extend it with `extends: ['../../packages/ui']` and import content via `@vb/content/...`.
export default defineNuxtConfig({
  alias: { '@vb': fileURLToPath(new URL('./', import.meta.url)) },
})
