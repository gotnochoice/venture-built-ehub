<script setup lang="ts">
// Unknown paths get a proper 404 inside the redesign (no hand-off to the old site).
const route = useRoute()
useHead({ title: 'Page not found | Venture Built' })
if (import.meta.server) useRequestEvent()!.node.res.statusCode = 404
const links = [
  { to: '/join-us', label: 'Join us' },
  { to: '/problems-to-solve', label: 'Problems to solve' },
  { to: '/investor-network', label: 'Investor network' },
  { to: '/partners', label: 'Partners' },
]
</script>

<template>
  <section class="bg-grid grid min-h-dvh place-items-center px-5 pt-24 text-center">
    <div>
      <p class="eyebrow-hand text-deep">Wrong turn</p>
      <h1 class="mt-3 text-[clamp(5rem,14vw,12rem)] leading-none tracking-[-0.06em]">404</h1>
      <p class="mx-auto mt-4 max-w-md text-ink/70">There’s nothing at <span class="font-mono text-sm">{{ route.path }}</span>. Try one of these instead.</p>
      <div class="mt-6 flex flex-wrap justify-center gap-2">
        <NuxtLink v-for="l in links" :key="l.to" :to="l.to" class="rounded-full bg-white px-4 py-2 text-sm shadow-[0_0_0_1px_rgb(10_31_20/.08)] transition hover:bg-mint">{{ l.label }}</NuxtLink>
      </div>
      <div class="mt-8 flex justify-center"><CtaLink to="/">Back home</CtaLink></div>
    </div>
  </section>
</template>
