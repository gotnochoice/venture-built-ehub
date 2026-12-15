<script setup lang="ts">
import { gsap } from 'gsap'

// Illustrative hours a student loses each week stitching it together alone.
const slots = [
  { need: 'Mentors', color: 'bg-sage', at: [0, 0], opts: [['LinkedIn cold DMs', 3], ['Alumni hunting', 4], ['A friend of a friend', 2]] },
  { need: 'Co-builders', color: 'bg-sky', at: [2, 0], opts: [['Group-chat roulette', 4], ['One weekend hackathon', 6], ['Your roommate, maybe', 1]] },
  { need: 'Know-how', color: 'bg-lime', at: [1, 1], opts: [['YouTube rabbit holes', 5], ['Scattered blog posts', 3], ['Trial and error', 6]] },
  { need: 'Real problems', color: 'bg-coral', at: [3, 1], opts: [['Guessing what to build', 3], ['Copying a US startup', 2], ['Whatever is trending', 2]] },
  { need: 'Feedback', color: 'bg-sand', at: [0, 2], opts: [['Friends who say it\'s great', 2], ['Waiting on replies', 3], ['Silence', 1]] },
  { need: 'Investors', color: 'bg-steel', at: [2, 2], opts: [['Googling "VCs in Lagos"', 3], ['Hoping for a warm intro', 4], ['A deck nobody reads', 2]] },
] as const
const notes = [
  { t: 're-explain your idea, again', at: [1, 0] },
  { t: 'find yet another group chat', at: [3, 0] },
  { t: 'wait a week for a reply', at: [2, 1] },
  { t: 'start from zero, again', at: [3, 2] },
]
const pick = ref(slots.map(() => 0))
const sum = () => slots.reduce((a, s, i) => a + (s.opts[pick.value[i]][1] as number), 0)
const total = ref(0)
const chats = ref(4)

const root = ref<HTMLElement | null>(null)
let timer = 0
onBeforeUnmount(() => clearInterval(timer))

useMotion(root, () => {
  const reduced = prefersReducedMotion()
  const counter = { v: 0 }
  const tickTo = (v: number, d = 0.8) => gsap.to(counter, { v, duration: d, ease: 'power2.out', onUpdate: () => (total.value = Math.round(counter.v)) })

  const tl = gsap.timeline({ scrollTrigger: { trigger: '.cost-grid', start: 'top 72%' } })
  tl.from('.cost-card', { y: 40, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.08 })
    .from('.cost-dot', { scale: 0, duration: 0.4, stagger: 0.08 }, 0.3)
    .add(() => { tickTo(sum(), 1.4) }, 0.3)
    .to(chats, { value: 6, duration: 1.2, ease: 'steps(2)', roundProps: 'value' }, 0.5)
    .from('.cost-total', { y: 20, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.1 }, 0.3)
  gsap.from('.cost-arrow', {
    drawSVG: 0, duration: 1.1, ease: 'power2.inOut', stagger: 0.18,
    scrollTrigger: { trigger: '.cost-grid', start: 'top 45%' },
  })
  gsap.from('.cost-note', {
    opacity: 0, y: 6, duration: 0.6, stagger: 0.18,
    scrollTrigger: { trigger: '.cost-grid', start: 'top 45%' },
  })
  if (reduced) return

  // Keep swapping one card's "usual way" for another; the total re-ticks every time.
  timer = window.setInterval(() => {
    const i = Math.floor(Math.random() * slots.length)
    const el = root.value?.querySelector(`[data-slot="${i}"] .swap`)
    if (!el) return
    gsap.to(el, {
      yPercent: -60, opacity: 0, duration: 0.3, ease: 'power2.in',
      onComplete: () => {
        pick.value[i] = (pick.value[i] + 1) % slots[i].opts.length
        tickTo(sum())
        gsap.fromTo(el, { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.5, ease: 'power3.out' })
      },
    })
  }, 1700)
})
</script>

<template>
  <section ref="root" class="relative bg-paper pb-[8vh] pt-[16vh]">
    <div class="gutter text-center">
      <p class="eyebrow-hand text-deep">the go-it-alone tax</p>
      <h2 class="mx-auto mt-3 max-w-[16ch] text-[clamp(2rem,3.3vw,4.4rem)] font-medium">Building shouldn't cost you this much</h2>
    </div>

    <div class="cost-grid relative mt-[8vh]">
      <!-- full-width grid lines -->
      <div class="cost-lines pointer-events-none absolute inset-y-0 left-0 right-0 hidden md:block" aria-hidden="true" />

      <div class="cost-area relative mx-5 grid grid-cols-2 gap-3 md:mx-0 md:block">
        <article v-for="(s, i) in slots" :key="s.need" :data-slot="i" class="cost-card cell flex flex-col justify-between rounded-[10px] bg-white p-[clamp(10px,0.8vw,14px)] shadow-[0_1px_2px_rgba(10,31,20,0.06)]"
          :style="{ '--c': s.at[0], '--r': s.at[1] }">
          <div>
            <span class="block size-[clamp(14px,1.1vw,20px)] rounded-[4px]" :class="s.color" />
            <p class="mt-2 text-[clamp(0.75rem,0.8vw,0.95rem)] font-semibold leading-tight">{{ s.need }}</p>
          </div>
          <div class="swap">
            <p class="text-[clamp(0.62rem,0.62vw,0.75rem)] leading-tight text-ink/50">{{ s.opts[pick[i]][0] }}</p>
            <p class="mt-1 text-[clamp(1rem,1.3vw,1.6rem)] font-medium tracking-tight">{{ s.opts[pick[i]][1] }}<span class="text-[0.6em]"> hrs/wk</span></p>
          </div>
        </article>

        <p v-for="n in notes" :key="n.t" class="cost-note cell hidden p-[0.6vw] font-hand text-[clamp(0.9rem,0.95vw,1.2rem)] leading-[1.05] text-coral md:block"
          :style="{ '--c': n.at[0], '--r': n.at[1] }">{{ n.t }}</p>

        <svg class="pointer-events-none absolute left-0 top-0 hidden h-[calc(var(--C)*4)] w-[calc(var(--C)*8)] text-coral md:block" viewBox="0 0 800 400" fill="none" aria-hidden="true">
          <g stroke="currentColor" stroke-width="1.3" stroke-linecap="round" vector-effect="non-scaling-stroke">
            <path class="cost-arrow" d="M100 62 C 140 66, 160 82, 152 112" /><path class="cost-arrow" d="M146 104 l6 9 l5 -10" />
            <path class="cost-arrow" d="M300 62 C 340 66, 360 82, 352 112" /><path class="cost-arrow" d="M346 104 l6 9 l5 -10" />
            <path class="cost-arrow" d="M200 160 C 225 205, 275 205, 300 160" /><path class="cost-arrow" d="M291 166 l9 -7 l2 11" />
            <path class="cost-arrow" d="M352 200 C 362 230, 345 255, 302 262" /><path class="cost-arrow" d="M310 256 l-9 6 l9 5" />
          </g>
        </svg>

        <!-- totals sit on the grid, marked by dots at the intersections -->
        <div class="cost-total cell col-span-2 mt-6 flex flex-col justify-end pb-[0.8vw] md:mt-0" style="--c: 5; --r: 1">
          <p class="text-[clamp(2.4rem,2.7vw,3.6rem)] font-medium leading-none tracking-tight">{{ total }}<sup class="text-[0.45em]">+</sup></p>
          <p class="text-[clamp(0.9rem,1vw,1.2rem)] font-medium">hrs a week</p>
        </div>
        <div class="cost-total cell flex flex-col justify-end pb-[0.8vw]" style="--c: 7; --r: 1">
          <p class="text-[clamp(2.4rem,2.7vw,3.6rem)] font-medium leading-none tracking-tight">{{ chats }}<sup class="text-[0.45em]">+</sup></p>
          <p class="text-[clamp(0.9rem,1vw,1.2rem)] font-medium">group chats</p>
        </div>
        <p class="cost-total cell pt-[0.8vw] text-[clamp(0.9rem,1vw,1.2rem)] font-medium leading-tight" style="--c: 6; --r: 2">and you hold<br>it all<br>together</p>

        <span class="cost-dot dot hidden md:block" style="--c: 6; --r: 2" /><span class="cost-dot dot hidden md:block" style="--c: 8; --r: 2" />
        <span class="cost-dot dot hidden md:block" style="--c: 7; --r: 3" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.cost-grid { --C: 9.3vw; --X: 12.6vw; }
.cost-lines {
  left: var(--X); right: calc(100vw - var(--X) - var(--C) * 8);
  top: calc(var(--C) * -0.5); bottom: calc(var(--C) * -0.5);
  background-image:
    linear-gradient(to right, rgb(10 31 20 / 0.09) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(10 31 20 / 0.09) 1px, transparent 1px);
  background-size: var(--C) var(--C);
  background-position: 0 calc(var(--C) * 0.5);
  mask-image: linear-gradient(to bottom, transparent, #000 12%, #000 88%, transparent);
}
@media (min-width: 768px) {
  .cost-area { position: relative; margin-left: var(--X); width: calc(var(--C) * 8); height: calc(var(--C) * 4); }
  .cell { position: absolute; left: calc(var(--c) * var(--C)); top: calc(var(--r) * var(--C)); width: var(--C); height: var(--C); }
  .cost-card { margin: 0.3vw; width: calc(var(--C) - 0.6vw); height: calc(var(--C) - 0.6vw); }
  .cost-total.cell { width: calc(var(--C) * 1.4); }
  .dot { position: absolute; left: calc(var(--c) * var(--C) - 3px); top: calc(var(--r) * var(--C) - 3px); width: 6px; height: 6px; background: var(--color-ink); }
}
@media (max-width: 767px) {
  .cost-card { min-height: 9.5rem; }
}
</style>
