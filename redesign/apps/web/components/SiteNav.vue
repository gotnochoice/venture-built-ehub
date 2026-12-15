<script setup lang="ts">
const hubUrl = useRuntimeConfig().public.hubUrl as string
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

const links = [
  { label: 'Programs', to: '/#programs' },
  { label: 'Problems', to: '/problems-to-solve' },
  { label: 'Investors', to: '/investor-network' },
  { label: 'Partners', to: '/partners' },
]
const open = ref(false)
const bar = ref<HTMLElement | null>(null)
const compact = ref(false)
const intro = useIntroDone()

onMounted(() => {
  const el = bar.value!
  gsap.set(el, { opacity: 0, y: -14 })
  onIntro(intro, () => gsap.to(el, { opacity: 1, y: 0, duration: 0.9, delay: 0.75, ease: 'expo.out' }))

  // Full-width outlined bar at the top; a compact white pill once you scroll.
  const full = () => document.documentElement.clientWidth - 24
  const pill = () => Math.min(document.documentElement.clientWidth - 24, 680)
  gsap.set(el, { width: full() })
  const st = ScrollTrigger.create({
    start: 60,
    onToggle: (self) => {
      compact.value = self.isActive
      gsap.to(el, {
        width: self.isActive ? pill() : full(),
        backgroundColor: self.isActive ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0)',
        duration: 0.8, ease: 'expo.inOut',
      })
    },
  })
  const onResize = () => gsap.set(el, { width: st.isActive ? pill() : full() })
  window.addEventListener('resize', onResize)
  onBeforeUnmount(() => { window.removeEventListener('resize', onResize); st.kill() })
})
</script>

<template>
  <header class="pointer-events-none fixed inset-x-0 top-3 z-50">
    <nav ref="bar" class="pointer-events-auto mx-auto grid w-[calc(100vw-24px)] grid-cols-[auto_1fr_auto] items-center overflow-hidden whitespace-nowrap rounded-full border border-ink/12 py-1 pl-4 pr-1 backdrop-blur-md md:grid-cols-[1fr_auto_1fr]">
      <NuxtLink to="/" class="flex items-center gap-2 text-[15px] font-semibold tracking-tight" aria-label="Venture Built home">
        <VbMark class="size-6" />
        <span>Venture Built</span>
      </NuxtLink>
      <ul class="hidden items-center gap-6 text-[13px] md:flex">
        <li v-for="l in links" :key="l.to">
          <NuxtLink :to="l.to" class="opacity-75 transition hover:opacity-100">{{ l.label }}</NuxtLink>
        </li>
      </ul>
      <div class="flex items-center justify-end gap-1">
        <a :href="`${hubUrl}/login`" class="hidden px-3 text-[13px] opacity-75 transition-opacity hover:opacity-100 lg:block" :class="compact && 'lg:hidden'">Log in</a>
        <CtaLink to="/join-us" variant="ink" class="cta--sm hidden sm:inline-flex">Join Venture Built</CtaLink>
        <button class="grid size-9 place-items-center rounded-full bg-ink text-white md:hidden" :aria-expanded="open" aria-label="Menu" @click="open = !open">
          <svg width="16" height="16" viewBox="0 0 16 16"><path :d="open ? 'M3 3l10 10M13 3L3 13' : 'M2 5h12M2 11h12'" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
        </button>
      </div>
    </nav>
    <Transition enter-from-class="opacity-0 -translate-y-2" leave-to-class="opacity-0 -translate-y-2" enter-active-class="transition" leave-active-class="transition">
      <div v-if="open" class="pointer-events-auto mx-3 mt-2 rounded-3xl bg-white p-5 shadow-xl md:hidden">
        <ul class="grid gap-3 text-lg">
          <li v-for="l in links" :key="l.to"><NuxtLink :to="l.to" @click="open = false">{{ l.label }}</NuxtLink></li>
          <li><a :href="`${hubUrl}/login`">Log in</a></li>
        </ul>
        <CtaLink to="/join-us" class="mt-5" @click="open = false">Join Venture Built</CtaLink>
      </div>
    </Transition>
  </header>
</template>
