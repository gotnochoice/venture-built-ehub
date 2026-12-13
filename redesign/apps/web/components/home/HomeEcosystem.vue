<script setup lang="ts">
import { gsap } from 'gsap'

const chips = [
  { t: 'Mentors', a: -90 }, { t: 'Co-builders', a: -35 }, { t: 'Investors', a: 30 },
  { t: 'Demo Day', a: 90 }, { t: 'Real problems', a: 150 }, { t: 'The Hub', a: 215 },
]
const pos = chips.map(c => ({
  x: Math.round(Math.cos((c.a * Math.PI) / 180) * 500) / 10,
  y: Math.round(Math.sin((c.a * Math.PI) / 180) * 500) / 10,
}))
const hours = ref(20)
const root = ref<HTMLElement | null>(null)

useMotion(root, () => {
  const build = (tl: gsap.core.Timeline) => {
    tl.from('.eco-ring', { scale: 0.5, rotate: -120, opacity: 0, svgOrigin: '100 100', duration: 1, ease: 'power2.inOut' })
      .from('.eco-stroke', { drawSVG: 0, duration: 1.1, ease: 'power2.inOut', stagger: 0.25 }, 0.3)
      .from('.eco-pill', { scale: 0, duration: 0.5, ease: 'back.out(2)' }, 1.1)
      .from('.eco-chip', { scale: 0, duration: 0.45, ease: 'back.out(2)', stagger: 0.12 }, 1.2)
      .from('.eco-side', { opacity: 0, x: (i: number) => (i ? 40 : -40), duration: 0.8, ease: 'power3.out' }, 0.4)
      .from('.eco-tile', { scale: 0, duration: 0.5, ease: 'back.out(2)' }, 1.9)
      .from('.eco-drop', { scaleY: 0, transformOrigin: '50% 0%', duration: 0.4, ease: 'none' }, 2.3)
      .from('.eco-card', { y: 40, opacity: 0, duration: 0.6, ease: 'power3.out' }, 2.6)
      .to(hours, { value: 0, duration: 1, ease: 'power2.out', roundProps: 'value' }, 2.8)
    return tl
  }
  const mm = gsap.matchMedia()
  mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
    build(gsap.timeline({ scrollTrigger: { trigger: root.value, start: 'top top', end: '+=1500', pin: true, scrub: 0.6 } }))
      .to({}, { duration: 0.6 })
  })
  mm.add('(max-width: 767px)', () => {
    build(gsap.timeline({ scrollTrigger: { trigger: root.value, start: 'top 60%' } }))
  })
  if (!prefersReducedMotion()) {
    gsap.to('.eco-spin', { rotate: 360, duration: 80, repeat: -1, ease: 'none' })
    gsap.to('.eco-unspin', { rotate: -360, duration: 80, repeat: -1, ease: 'none' })
  }
})
</script>

<template>
  <section ref="root" class="eco relative flex min-h-[100svh] items-center overflow-hidden bg-paper py-20">
    <div class="eco-lines pointer-events-none absolute inset-0 hidden md:block" aria-hidden="true" />

    <div class="relative w-full">

      <h2 class="mb-10 text-center text-[1.8rem] font-medium leading-[1.08] md:hidden">Every pathway, in one ecosystem.<br>Everything on it, connected.</h2>
      <div class="flex flex-col items-center">
        <div class="relative size-[min(78vw,clamp(260px,22vw,420px))]">
          <!-- headings sit level with the ring's centre, hugging its edges -->
          <h2 class="eco-side absolute right-[calc(100%+3.2vw)] top-1/2 -mt-[1.08em] hidden whitespace-nowrap text-right text-[clamp(1.6rem,2.3vw,3rem)] font-medium leading-[1.08] md:block">Every pathway,<br>in one ecosystem</h2>
          <h2 class="eco-side absolute left-[calc(100%+3.2vw)] top-1/2 -mt-[1.08em] hidden whitespace-nowrap text-left text-[clamp(1.6rem,2.3vw,3rem)] font-medium leading-[1.08] md:block">Everything on it,<br>connected.</h2>
          <svg viewBox="0 0 200 200" class="absolute inset-0 size-full overflow-visible" aria-hidden="true">
            <circle class="eco-ring" cx="100" cy="100" r="88" fill="none" stroke="#0A1F14" stroke-width="0.8" stroke-dasharray="3 3" />
            <!-- the VB mark, drawn as thick strokes -->
            <g fill="none" stroke="#00B465" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" transform="translate(54 66) scale(0.75)">
              <path class="eco-stroke" d="M6 6 L34 84 L62 6" />
              <path class="eco-stroke" d="M74 6 V84 H102 A20 20 0 0 0 102 46 H78 H98 A19 19 0 0 0 98 6 Z" />
            </g>
          </svg>
          <span class="eco-pill absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-ink px-4 py-2 text-[clamp(0.75rem,0.8vw,0.95rem)] font-medium text-white">Your idea</span>
          <div class="eco-spin absolute inset-[6%]">
            <div v-for="(c, i) in chips" :key="c.t" class="absolute inset-0 grid place-items-center" :style="{ transform: `translate(${pos[i].x}%, ${pos[i].y}%)` }">
              <span class="eco-chip block whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-[clamp(0.62rem,0.7vw,0.85rem)] font-medium shadow-[0_1px_3px_rgba(10,31,20,0.12)]">
                <span class="eco-unspin inline-block">{{ c.t }}</span>
              </span>
            </div>
          </div>
        </div>

        <div class="eco-tile mt-4 grid size-[clamp(44px,3.6vw,64px)] place-items-center rounded-[22%] bg-brand">
          <VbMark class="w-3/5 brightness-0" />
        </div>
        <div class="eco-drop h-[6vh] w-px bg-ink/40" />
        <div class="eco-card w-[clamp(200px,13vw,260px)] rounded-xl bg-white p-4 text-center shadow-[0_1px_2px_rgba(10,31,20,0.06)]">
          <p class="text-[clamp(0.9rem,0.95vw,1.1rem)] font-semibold">Venture Built</p>
          <p class="text-xs text-ink/55">All of the above</p>
          <p class="mt-2 text-[clamp(2rem,2.4vw,3rem)] font-medium leading-none tracking-tight">₦0</p>
          <p class="mt-1 text-xs text-ink/55">0% equity · {{ hours }} hrs hunting</p>
        </div>
      </div>

    </div>
  </section>
</template>

<style scoped>
.eco-lines {
  left: 12.6vw; right: 13vw;
  background-image:
    linear-gradient(to right, rgb(10 31 20 / 0.08) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(10 31 20 / 0.08) 1px, transparent 1px);
  background-size: 9.3vw 9.3vw;
  mask-image: linear-gradient(to bottom, transparent, #000 15%, #000 85%, transparent);
}
</style>
