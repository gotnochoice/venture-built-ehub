<script setup lang="ts">
import { gsap } from 'gsap'

const chapters = [
  { n: '01', name: 'Obafemi Awolowo University', status: 'Live', c: 'bg-brand', t: 'text-brand', lines: ['Community, Club and Cohort', 'Founding chapter, Ile-Ife'], to: '/location/oau' },
  { n: '02', name: 'Your campus', status: 'Up next', c: 'bg-sand', t: 'text-sand', lines: ['Student-led chapter', 'Bring Venture Built to your school'], to: '/campus-ambassador' },
  { n: '03', name: 'Across Nigeria', status: 'Up next', c: 'bg-sky', t: 'text-[#7fb9d1]', lines: ['More campuses, one network', 'Shared Hub and investor access'], to: '/join-us' },
  { n: '04', name: "Africa's top campuses", status: 'Up next', c: 'bg-coral', t: 'text-coral', lines: ['Connecting student talent', 'across the continent'], to: '/join-us' },
]
const root = ref<HTMLElement | null>(null)

useMotion(root, () => {
  const mm = gsap.matchMedia()
  mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
    const stage = root.value!.querySelector<HTMLElement>('.ch-stage')!
    const cards = gsap.utils.toArray<HTMLElement>('.ch-card')
    const arc = root.value!.querySelector<SVGElement>('.ch-arc')!
    const nums = cards.map(c => c.querySelector<HTMLElement>('.ch-num')!)
    const STEP = 21 // degrees between cards along the arc
    const st = { p: 0 }
    // Cards ride a big circle: the active one sits on the crest, the others tilt down either side.
    const place = () => {
      const w = stage.offsetWidth, h = stage.offsetHeight
      const R = w * 0.62, cx = w / 2, cy = h * 0.52 + R
      cards.forEach((card, i) => {
        const a = (i - st.p * (cards.length - 1)) * STEP
        const r = (a * Math.PI) / 180
        gsap.set(card, {
          x: cx + R * Math.sin(r) - card.offsetWidth / 2,
          y: cy - R * Math.cos(r) - card.offsetHeight / 2,
          rotate: a, opacity: Math.abs(a) > 60 ? 0 : 1,
        })
        // the numeral drifts inside its card as the card travels the arc
        gsap.set(nums[i], { yPercent: gsap.utils.clamp(-40, 40, a * 0.9), xPercent: a * -0.25 })
      })
      gsap.set(arc, { width: R * 2, height: R * 2, x: cx - R, y: cy - R })
    }
    place()
    const tw = gsap.to(st, {
      p: 1, ease: 'none', onUpdate: place,
      scrollTrigger: { trigger: root.value, start: 'top top', end: () => `+=${cards.length * 600}`, pin: true, scrub: 0.8, invalidateOnRefresh: true, onRefresh: place },
    })
    return () => tw.kill()
  })
})
</script>

<template>
  <section ref="root" class="relative overflow-hidden bg-paper md:h-[100svh]">
    <div class="gutter relative z-10 pt-[14vh] text-center">
      <p class="eyebrow-hand text-deep">The roadmap</p>
      <h2 class="mx-auto mt-2 max-w-[16ch] text-[clamp(2rem,3.3vw,4.4rem)] font-medium leading-[1.02]">Starting at OAU. Built to travel.</h2>
    </div>
    <div class="ch-stage relative mt-10 grid gap-4 px-5 pb-16 sm:grid-cols-2 md:absolute md:inset-0 md:mt-0 md:block md:p-0">
      <svg class="ch-arc pointer-events-none absolute left-0 top-0 hidden overflow-visible md:block" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="99" fill="none" stroke="rgb(10 31 20 / 0.28)" stroke-width="3" stroke-dasharray="0.4 0.9" />
        <path d="M83 2.5 A99 99 0 0 1 117 2.5" fill="none" stroke="#F2876B" stroke-width="3" stroke-dasharray="0.4 0.9" />
      </svg>
      <NuxtLink v-for="c in chapters" :key="c.n" :to="c.to"
        class="ch-card block overflow-hidden rounded-[clamp(12px,1vw,18px)] bg-white shadow-[0_20px_50px_-25px_rgba(10,31,20,0.35)] md:absolute md:left-0 md:top-0 md:w-[clamp(240px,17vw,340px)]">
        <div class="relative h-[clamp(140px,11vw,220px)] overflow-hidden" :class="c.c">
          <span class="absolute right-3 top-3 z-10 rounded-full bg-white px-2.5 font-hand text-[clamp(1rem,1.15vw,1.45rem)]" :class="c.t">{{ c.status }}</span>
          <!-- numeral + label move together; the label sits in the counter of the leading 0 so it never collides -->
          <span class="ch-num absolute -left-[3%] top-[-6%] flex text-[clamp(10rem,13.5vw,17rem)] font-semibold leading-[0.8] tracking-[-0.08em] text-white">
            <span class="relative">0<span class="label-mono absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[clamp(0.5rem,0.6vw,0.72rem)] tracking-[0.12em] text-white">Chapter</span></span><span>{{ c.n.slice(1) }}</span>
          </span>
        </div>
        <div class="p-[clamp(12px,1vw,18px)]">
          <p class="text-[clamp(0.95rem,1vw,1.2rem)] font-semibold">{{ c.name }}</p>
          <ul class="mt-2 grid gap-1 text-[clamp(0.72rem,0.75vw,0.9rem)] text-ink/70">
            <li v-for="l in c.lines" :key="l" class="flex items-center gap-2 border-b border-ink/8 pb-1"><span class="size-1.5 bg-ink" />{{ l }}</li>
          </ul>
        </div>
      </NuxtLink>
    </div>
  </section>
</template>
