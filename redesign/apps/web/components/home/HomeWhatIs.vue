<script setup lang="ts">
import { gsap } from 'gsap'
import { SplitText } from 'gsap/SplitText'

const root = ref<HTMLElement | null>(null)

// Satellites around the core (angle in deg, distance as a multiple of the core size).
const satellites = [
  { a: -112, d: 0.98, c: 'bg-sand', s: 'rounded-md rotate-[30deg]', z: 0.62, icon: 'spark' },
  { a: -62, d: 0.98, c: 'bg-lime', s: 'rounded-full', z: 0.58, icon: 'dot' },
  { a: -8, d: 0.95, c: 'bg-sage', s: 'rounded-md -rotate-12', z: 0.62, icon: 'cal' },
  { a: 42, d: 0.96, c: 'bg-sky', s: 'rounded-sm', z: 0.44, icon: 'moon' },
  { a: 92, d: 1.0, c: 'bg-sand', s: 'rounded-md rotate-[38deg]', z: 0.6, icon: 'bag' },
  { a: 138, d: 0.97, c: 'bg-lime', s: 'rounded-full', z: 0.55, icon: 'dot' },
  { a: 182, d: 0.98, c: 'bg-steel', s: 'rounded-full', z: 0.62, icon: 'file' },
  { a: 228, d: 0.95, c: 'bg-sky', s: 'rounded-sm', z: 0.4, icon: 'chat' },
]
// Pre-rounded offsets (server and client trig can differ in the last digit and break hydration)
const offsets = satellites.map(s => ({
  x: Math.round(Math.cos((s.a * Math.PI) / 180) * s.d * 1000) / 10,
  y: Math.round(Math.sin((s.a * Math.PI) / 180) * s.d * 1000) / 10,
}))
const ICONS: Record<string, string> = {
  spark: 'M8 2v12M2 8h12M4 4l8 8M12 4l-8 8',
  dot: 'M8 5a3 3 0 1 0 0 6a3 3 0 1 0 0-6',
  cal: 'M3 4h10v9H3zM3 7h10M6 2v3M10 2v3',
  moon: 'M11 3a5 5 0 1 0 2 7a4 4 0 0 1-2-7z',
  bag: 'M3 6h10l-1 7H4zM6 6V4a2 2 0 0 1 4 0v2',
  file: 'M4 2h6l3 3v9H4zM10 2v3h3',
  chat: 'M2 3h12v8H6l-3 3v-3H2z',
}

useMotion(root, () => {
  const statement = SplitText.create('.wi-statement', { type: 'lines', mask: 'lines' })
  gsap.from(statement.lines, {
    yPercent: 105, duration: 1.1, ease: 'expo.out', stagger: 0.08,
    scrollTrigger: { trigger: '.wi-statement', start: 'top 78%' },
  })
  gsap.from('.wi-eyebrow', { opacity: 0, x: -10, duration: 0.8, scrollTrigger: { trigger: '.wi-statement', start: 'top 78%' } })

  const side = SplitText.create('.wi-side', { type: 'lines', mask: 'lines' })
  gsap.from(side.lines, {
    yPercent: 105, duration: 1, ease: 'expo.out', stagger: 0.08,
    scrollTrigger: { trigger: '.wi-orbit', start: 'top 55%' },
  })

  // Satellites pop out of the core one by one as you scroll in
  const sats = gsap.utils.toArray<HTMLElement>('.wi-sat')
  sats.forEach((el, i) => {
    gsap.from(el, {
      xPercent: -parseFloat(el.dataset.x!), yPercent: -parseFloat(el.dataset.y!), scale: 0,
      ease: 'back.out(1.5)',
      scrollTrigger: { trigger: '.wi-orbit', start: `top ${72 - i * 3}%`, end: `top ${52 - i * 3}%`, scrub: 0.6 },
    })
  })
  if (!prefersReducedMotion()) {
    gsap.to('.wi-ring', { rotate: 360, duration: 90, repeat: -1, ease: 'none' })
    gsap.to('.wi-sat-in', { rotate: -360, duration: 90, repeat: -1, ease: 'none' })
  }

  // As the next card rises over it, everything here (and the puck) softens and blurs out
  gsap.to([root.value!.querySelector('.wi-inner'), document.querySelector('[data-puck]')].filter(Boolean), {
    filter: 'blur(10px)', opacity: 0.35, ease: 'none',
    scrollTrigger: { trigger: root.value, start: 'bottom 45%', end: 'bottom top', scrub: true },
  })
})
</script>

<template>
  <section ref="root" class="bg-grid relative pb-[38vh] pt-[42vh]">
    <div class="wi-inner">
      <div class="gutter grid gap-6 md:grid-cols-[33%_1fr]">
        <p class="wi-eyebrow eyebrow-hand text-deep">What is Venture Built</p>
        <p class="wi-statement max-w-[58rem] text-[clamp(1.5rem,2.15vw,2.9rem)] font-medium leading-[1.14] tracking-tight">
          Exceptional talent is everywhere. The opportunity to build isn't. Venture Built brings students together, grows their skills through learning and building, and connects them with founders, operators and investors.
        </p>
      </div>

      <div class="wi-orbit relative mt-[12vh] grid items-center gap-10 md:grid-cols-[1fr_auto_1fr]">
        <div class="hidden md:block" />
        <div class="relative mx-auto size-[clamp(110px,8.4vw,170px)]">
          <!-- the hero puck lands exactly on this element -->
          <div data-orbit-core class="absolute inset-0 rounded-full" />
          <div class="wi-ring absolute inset-0">
            <div v-for="(s, i) in satellites" :key="i" class="absolute inset-0"
              :style="{ transform: `translate(${offsets[i].x}%, ${offsets[i].y}%)` }">
              <div class="wi-sat size-full" :data-x="offsets[i].x" :data-y="offsets[i].y">
              <div class="wi-sat-in grid size-full place-items-center">
                <div class="grid place-items-center" :class="[s.c, s.s]" :style="{ width: `${s.z * 100}%`, height: `${s.z * 100}%` }">
                  <svg viewBox="0 0 16 16" class="w-[28%]" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path :d="ICONS[s.icon]" /></svg>
                </div>
              </div>
              </div>
            </div>
          </div>
        </div>
        <p class="wi-side gutter max-w-sm text-[clamp(0.95rem,1vw,1.2rem)] font-medium leading-snug md:ml-[6vw] md:px-0">
          Start wherever you are: through our Community, the Club at OAU, or the 12-week Cohort. Every path is free.
        </p>
      </div>
    </div>
  </section>
</template>
