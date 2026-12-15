<script setup lang="ts">
import { gsap } from 'gsap'

const star = (pts: number, ro: number, ri: number) =>
  'M' + Array.from({ length: pts * 2 }, (_, i) => {
    const r = i % 2 ? ri : ro, a = (Math.PI * i) / pts - Math.PI / 2
    return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`
  }).join(' L') + ' Z'

const GLYPHS: Record<string, string> = {
  burst: star(12, 44, 24),
  pinwheel: 'M50 50C50 22 66 8 86 14 82 34 70 50 50 50Zm0 0c28 0 42 16 36 36-20-4-36-16-36-36Zm0 0c0 28-16 42-36 36 4-20 16-36 36-36Zm0 0C22 50 8 34 14 14c20 4 36 16 36 36Z',
  comb: 'M6 88 V30 H22 V68 H34 V30 H50 V68 H62 V30 H78 V68 H90 V30 H94 V88 Z',
  arch: 'M10 90 V50 A40 40 0 0 1 90 50 V90 H68 V50 A18 18 0 0 0 32 50 V90 Z',
  leaf: 'M8 78 C14 34 52 14 92 22 C86 62 54 86 8 78 Z',
  chevron: 'M8 18 L50 48 L92 18 V52 L50 84 L8 52 Z',
  moon: 'M18 50 A32 32 0 1 0 82 50 H62 A12 12 0 1 1 38 50 Z',
  arrows: 'M10 10 H40 L31 19 L45 33 L33 45 L19 31 L10 40 Z M90 10 V40 L81 31 L67 45 L55 33 L69 19 L60 10 Z M90 90 H60 L69 81 L55 67 L67 55 L81 69 L90 60 Z M10 90 V60 L19 69 L33 55 L45 67 L31 81 L40 90 Z',
  blades: star(5, 46, 12),
}
const START = 'M50 22 A28 28 0 1 1 49.9 22 Z'

const groups = [
  { tag: 'Explore', title: 'From curiosity to a real problem', tiles: [
    { t: 'Start with what pulls you', c: 'bg-sky', g: 'moon' },
    { t: 'Problems to solve', c: 'bg-coral', g: 'comb' },
    { t: 'Understand who has it', c: 'bg-lime', g: 'blades' },
  ] },
  { tag: 'Build', title: 'From a solution to something people use', tiles: [
    { t: 'Shape a solution', c: 'bg-sand', g: 'leaf' },
    { t: 'Test with real people', c: 'bg-steel', g: 'pinwheel' },
    { t: 'Monthly builds', c: 'bg-sage', g: 'arch', note: 'in the Club' },
  ] },
  { tag: 'Launch', title: 'Out into the world', tiles: [
    { t: 'Demo Day', c: 'bg-steel', g: 'burst' },
    { t: 'Investor network', c: 'bg-lime', g: 'arrows', note: '34 investors' },
    { t: 'The Grand Pitch', c: 'bg-coral', g: 'chevron', note: 'then do it again' },
  ] },
]

const root = ref<HTMLElement | null>(null)
useMotion(root, () => {
  const reduced = prefersReducedMotion()
  gsap.utils.toArray<HTMLElement>('.j-tile').forEach((tile) => {
    // tiles flip up into place as they arrive
    if (!reduced) {
      gsap.fromTo(tile, { rotateX: 58, y: 70, opacity: 0.4, transformOrigin: '50% 100%' }, {
        rotateX: 0, y: 0, opacity: 1, ease: 'none',
        scrollTrigger: { trigger: tile, start: 'top bottom', end: 'top 70%', scrub: true },
      })
    }
    const g = tile.querySelector<SVGPathElement>('.glyph')!
    const target = g.getAttribute('data-to')!
    gsap.fromTo(g, { morphSVG: START, rotate: -90, svgOrigin: '50 50' }, {
      morphSVG: target, rotate: 0, duration: 1.1, ease: 'power3.inOut',
      scrollTrigger: { trigger: tile, start: 'top 72%', toggleActions: 'play none none reverse' },
    })
  })
  gsap.from('.j-intro > *', { y: 24, opacity: 0, stagger: 0.08, duration: 0.8, ease: 'power3.out', scrollTrigger: { trigger: '.j-intro', start: 'top 80%' } })
})
</script>

<template>
  <section ref="root" class="relative bg-paper py-[14vh]">
    <div class="j-intro gutter text-center">
      <p class="eyebrow-hand text-deep">The building journey</p>
      <h2 class="mx-auto mt-3 max-w-[18ch] text-[clamp(2rem,3.3vw,4.4rem)] font-medium">From curiosity to something built</h2>
      <p class="mt-3 text-[clamp(0.95rem,1vw,1.2rem)] text-ink/70">Everyone starts somewhere different. Join at any step.</p>
    </div>

    <div class="mt-[10vh] grid gap-[6vh]">
      <div v-for="g in groups" :key="g.tag" class="grid gap-5 px-5 md:grid-cols-[38%_auto] md:px-0">
        <div class="md:pl-[14vw]">
          <div class="md:sticky md:top-[18vh]">
            <span class="label-mono rounded-full border border-ink/40 px-2 py-0.5 text-[0.58rem]">{{ g.tag }}</span>
            <p class="mt-2 max-w-[12ch] text-[clamp(1rem,1.15vw,1.5rem)] font-medium leading-tight">{{ g.title }}</p>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-[0.6vw] [perspective:1200px] sm:grid-cols-3 md:w-[47vw]">
          <article v-for="t in g.tiles" :key="t.t" class="j-tile relative flex aspect-square flex-col overflow-hidden rounded-[clamp(10px,0.8vw,14px)] p-[clamp(10px,0.9vw,16px)]" :class="t.c">
            <h3 class="text-[clamp(0.9rem,1vw,1.25rem)] font-semibold leading-tight tracking-tight">{{ t.t }}</h3>
            <p v-if="t.note" class="font-hand text-[clamp(0.9rem,0.95vw,1.2rem)] leading-tight">{{ t.note }}</p>
            <svg class="mt-auto w-[40%]" viewBox="0 0 100 100" aria-hidden="true">
              <path class="glyph" :d="GLYPHS[t.g]" :data-to="GLYPHS[t.g]" fill="#0A1F14" />
            </svg>
          </article>
        </div>
      </div>
    </div>
  </section>
</template>
