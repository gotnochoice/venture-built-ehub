<script setup lang="ts">
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'

const words = ['the classroom', 'your campus', 'what you imagine', 'your first idea', 'the lecture hall']

/* ---------- Bento: 11 x 3 cells drawn as SVG paths so they can morph ---------- */
const COLS = 11
const ROWS = 3
const U = 100 // one cell in SVG units
const CENTER = 1 * COLS + 5

type Fn = (x: number, y: number) => string
const P = (pts: number[][]) => 'M' + pts.map(p => p.join(',')).join(' L') + ' Z'
const SHAPES: Record<string, Fn> = {
  square: (x, y) => P([[x, y], [x + U, y], [x + U, y + U], [x, y + U]]),
  circle: (x, y) => `M${x + 50},${y} A50,50 0 1 1 ${x + 50},${y + 100} A50,50 0 1 1 ${x + 50},${y} Z`,
  qTL: (x, y) => `M${x},${y} L${x + U},${y} A100,100 0 0 1 ${x},${y + U} Z`,
  qTR: (x, y) => `M${x + U},${y} L${x + U},${y + U} A100,100 0 0 1 ${x},${y} Z`,
  qBR: (x, y) => `M${x + U},${y + U} L${x},${y + U} A100,100 0 0 1 ${x + U},${y} Z`,
  qBL: (x, y) => `M${x},${y + U} L${x},${y} A100,100 0 0 1 ${x + U},${y + U} Z`,
  archUp: (x, y) => `M${x},${y + U} L${x},${y + 50} A50,50 0 0 1 ${x + U},${y + 50} L${x + U},${y + U} Z`,
  archDown: (x, y) => `M${x + U},${y} L${x + U},${y + 50} A50,50 0 0 1 ${x},${y + 50} L${x},${y} Z`,
  archLeft: (x, y) => `M${x + U},${y} L${x + U},${y + U} L${x + 50},${y + U} A50,50 0 0 1 ${x + 50},${y} Z`,
  archRight: (x, y) => `M${x},${y + U} L${x},${y} L${x + 50},${y} A50,50 0 0 1 ${x + 50},${y + U} Z`,
  tBL: (x, y) => P([[x, y], [x, y + U], [x + U, y + U]]),
  tBR: (x, y) => P([[x + U, y], [x + U, y + U], [x, y + U]]),
  tTL: (x, y) => P([[x, y], [x + U, y], [x, y + U]]),
  tTR: (x, y) => P([[x, y], [x + U, y], [x + U, y + U]]),
  leaf: (x, y) => `M${x},${y + U} A100,100 0 0 1 ${x + U},${y} A100,100 0 0 1 ${x},${y + U} Z`,
  leaf2: (x, y) => `M${x},${y} A100,100 0 0 1 ${x + U},${y + U} A100,100 0 0 1 ${x},${y} Z`,
  diamond: (x, y) => P([[x + 50, y + 6], [x + 94, y + 50], [x + 50, y + 94], [x + 6, y + 50]]),
  empty: (x, y) => P([[x + 50, y + 50], [x + 50, y + 50], [x + 50, y + 50], [x + 50, y + 50]]),
  // two-cell stretches (the neighbour to the right collapses)
  wRect: (x, y) => P([[x, y], [x + 2 * U, y], [x + 2 * U, y + U], [x, y + U]]),
  wPara: (x, y) => P([[x, y + U], [x + U, y], [x + 2 * U, y], [x + U, y + U]]),
  wPara2: (x, y) => P([[x, y], [x + U, y], [x + 2 * U, y + U], [x + U, y + U]]),
  wTri: (x, y) => P([[x, y + U], [x + 2 * U, y], [x + 2 * U, y + U]]),
  wPill: (x, y) => `M${x},${y} L${x + 150},${y} A50,50 0 0 1 ${x + 150},${y + U} L${x},${y + U} Z`,
}
const SINGLE = ['square', 'square', 'circle', 'qTL', 'qTR', 'qBR', 'qBL', 'archUp', 'archDown', 'archLeft', 'archRight',
  'tBL', 'tBR', 'tTL', 'tTR', 'leaf', 'leaf2', 'diamond', 'empty']
const WIDE = ['wRect', 'wPara', 'wPara2', 'wTri', 'wPill']
const COLORS = ['#00B465', '#5FD497', '#B9E86A', '#B9E86A', '#A9C2AB', '#BFE3F2', '#F2876B', '#F2C46D', '#A9C9D6']

// Seeded first paint so server and client agree.
let seed = 11
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const pick = <T,>(a: readonly T[], r = rand) => a[Math.floor(r() * a.length)]

type Cell = { i: number; x: number; y: number; shape: string; color: string; covered: boolean }
const cells: Cell[] = Array.from({ length: COLS * ROWS }, (_, i) => ({
  i, x: (i % COLS) * U, y: Math.floor(i / COLS) * U,
  shape: i === CENTER ? 'empty' : pick(SINGLE), color: pick(COLORS), covered: false,
}))
const initialD = cells.map(c => SHAPES[c.shape](c.x, c.y))

/* ---------- Refs ---------- */
const root = ref<HTMLElement | null>(null)
const word = ref<HTMLElement | null>(null)
const puck = ref<HTMLElement | null>(null)
const intro = useIntroDone()
let morphTimer = 0
onBeforeUnmount(() => clearInterval(morphTimer))

useMotion(root, () => {
  const reduced = prefersReducedMotion()
  const paths = gsap.utils.toArray<SVGPathElement>('.cell-path')

  /* Word: one span per character so it can fade out / in letter by letter */
  const setChars = (t: string) => {
    word.value!.innerHTML = t.split('').map(c => `<span class="ch">${c === ' ' ? '&nbsp;' : c}</span>`).join('')
    return word.value!.querySelectorAll('.ch')
  }
  setChars(words[0])

  const split = SplitText.create('.hero-p', { type: 'lines', mask: 'lines' })

  /* Hidden until the loader wipes */
  gsap.set('.hero-line', { yPercent: 115 })
  gsap.set(split.lines, { yPercent: 105 })
  gsap.set('.hero-cta, .bento-label, .bento-dot', { opacity: 0 })
  gsap.set(paths, { scale: 0, transformOrigin: '50% 50%' })
  gsap.set('.puck-inner', { scale: 0 })

  onIntro(intro, () => {
    const tl = gsap.timeline({ delay: 0.25 })
    tl.to('.hero-line', { yPercent: 0, duration: 1.2, ease: 'expo.out', stagger: 0.09 })
      .to(split.lines, { yPercent: 0, duration: 1, ease: 'expo.out', stagger: 0.07 }, 0.25)
      .to('.hero-cta', { opacity: 1, duration: 0.8 }, 0.6)
      .to('.puck-inner', { scale: 1, duration: 0.9, ease: 'back.out(1.6)' }, 0)
      // shapes burst out from the centre cell: small first, then full size
      .to(paths, {
        scale: 1, duration: 0.9, ease: 'back.out(1.3)',
        stagger: { grid: [ROWS, COLS], from: CENTER, amount: 0.75 },
      }, 0.1)
      .to('.bento-dot, .bento-label', { opacity: 1, duration: 0.6, stagger: 0.04 }, 0.6)
      .add(() => startLoops(), 1.2)
  })

  /* ---------- Continuous behaviour ---------- */
  let wordIdx = 0
  let active = true
  ScrollTrigger.create({ trigger: root.value, start: 'top bottom', end: 'bottom top', onToggle: s => (active = s.isActive) })

  const swapWord = () => {
    const next = words[(++wordIdx) % words.length]
    const old = word.value!.querySelectorAll('.ch')
    gsap.timeline()
      .to(old, { color: '#9FDDBB', duration: 0.25, stagger: 0.03, ease: 'none' })
      .to(old, { opacity: 0, duration: 0.3, stagger: 0.03, ease: 'none' }, 0.12)
      .add(() => {
        const fresh = setChars(next)
        gsap.fromTo(fresh, { opacity: 0, color: '#9FDDBB' },
          { opacity: 1, color: '#0A1F14', duration: 0.55, stagger: 0.04, ease: 'power1.out' })
      })
  }

  const morph = (c: Cell, shape: string, color = c.color) => {
    c.shape = shape; c.color = color
    gsap.to(paths[c.i], { morphSVG: SHAPES[shape](c.x, c.y), fill: color, duration: 0.85, ease: 'power3.inOut' })
  }
  const morphStep = () => {
    if (!active) return
    for (let n = 0; n < 3; n++) {
      const c = cells[Math.floor(Math.random() * cells.length)]
      if (c.i === CENTER || c.covered) continue
      const right = cells[c.i + 1]
      const wasWide = WIDE.includes(c.shape)
      const canWide = c.i % COLS < COLS - 1 && right && right.i !== CENTER && !WIDE.includes(right.shape)
      const goWide = canWide && Math.random() < 0.28
      const color = Math.random() < 0.35 ? pick(COLORS, Math.random) : c.color
      if (goWide) {
        morph(c, pick(WIDE, Math.random), color)
        right.covered = true
        morph(right, 'empty')
      } else {
        morph(c, pick(SINGLE, Math.random), color)
        if (wasWide && right) { right.covered = false; morph(right, pick(SINGLE, Math.random), pick(COLORS, Math.random)) }
      }
    }
  }

  const startLoops = () => {
    if (reduced) return
    morphTimer = window.setInterval(() => {
      morphStep()
    }, 700)
    gsap.timeline({ repeat: -1 }).to({}, { duration: 3.2 }).add(() => { if (active) swapWord() })
  }

  /* ---------- Logo hand-off: the centre puck holds its place on screen and becomes the "What is" core ---------- */
  const core = () => document.querySelector<HTMLElement>('[data-orbit-core]')
  const from = () => root.value?.querySelector<HTMLElement>('[data-puck-from]') ?? null
  const docRect = (el: HTMLElement | null) => {
    if (!el) return { x: 0, y: 0, w: 1 }
    const r = el.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + window.scrollY + r.height / 2, w: r.width }
  }
  if (core() && !reduced) {
    gsap.to(puck.value, {
      x: () => docRect(core()).x - docRect(from()).x,
      y: () => docRect(core()).y - docRect(from()).y,
      scale: () => docRect(core()).w / docRect(from()).w,
      ease: 'none',
      scrollTrigger: {
        start: 0,
        end: () => docRect(core()).y - window.innerHeight / 2,
        scrub: true,
        invalidateOnRefresh: true,
      },
    })
  }
})
</script>

<template>
  <section ref="root" class="hero relative min-h-[100svh] pb-[6vh] pt-28 md:pt-32">
    <!-- vertical guides framing the bento, full section height -->
    <span class="absolute inset-y-0 left-[4%] w-px bg-ink/8 md:left-[17.4%]" />
    <span class="absolute inset-y-0 right-[4%] w-px bg-ink/8 md:right-[17.4%]" />

    <div class="gutter relative flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
      <h1 class="text-[clamp(2.6rem,4.4vw,6.2rem)] leading-[1]">
        <span class="block overflow-hidden"><span class="hero-line block">Build beyond</span></span>
        <span class="block overflow-hidden pb-[0.08em]"><span class="hero-line block"><span ref="word" class="word whitespace-nowrap">{{ words[0] }}</span></span></span>
      </h1>
      <div class="md:mr-[2vw] md:w-[30vw] md:max-w-[560px] md:pt-[0.6vw]">
        <p class="hero-p text-[clamp(1rem,1.05vw,1.35rem)] font-medium leading-[1.3]">
          An ecosystem discovering exceptional student talent and equipping them to build category-defining products. Free to join, no fees, no equity.
        </p>
        <div class="hero-cta mt-5 flex flex-wrap gap-2">
          <CtaLink to="/community" variant="ink">Join the Community</CtaLink>
          <CtaLink to="/apply" variant="ghost">Apply for the Cohort</CtaLink>
        </div>
      </div>
    </div>

    <div class="relative mt-[clamp(2.5rem,4.5vw,5rem)]">
      <span class="absolute inset-x-0 top-0 h-px bg-ink/10" />
      <span class="absolute inset-x-0 bottom-0 h-px bg-ink/10" />
      <div class="bento relative mx-auto w-[92%] md:w-[65.2%]">
        <svg :viewBox="`0 0 ${COLS * U} ${ROWS * U}`" class="block h-auto w-full overflow-visible" aria-hidden="true">
          <path v-for="c in cells" :key="c.i" class="cell-path" :d="initialD[c.i]" :fill="c.color" />
        </svg>

        <!-- corner dots + labels sit just outside the frame -->
        <span class="bento-dot -left-[3px] -top-[3px]" /><span class="bento-dot -right-[3px] -top-[3px]" />
        <span class="bento-dot -bottom-[3px] -left-[3px]" /><span class="bento-dot -bottom-[3px] -right-[3px]" />
        <span class="bento-label right-full top-0 -translate-y-full pr-2">Community</span>
        <span class="bento-label left-full top-0 -translate-y-full pl-2">Club</span>
        <span class="bento-label bottom-0 right-full translate-y-full pr-2">Cohort</span>
        <span class="bento-label bottom-0 left-full translate-y-full pl-2">The Hub</span>

        <div data-puck-from class="absolute left-[45.4545%] top-[33.333%] h-[33.333%] w-[9.0909%]" />
        <div ref="puck" data-puck class="pointer-events-none absolute left-[45.4545%] top-[33.333%] z-30 h-[33.333%] w-[9.0909%] will-change-transform">
          <div class="puck-inner grid size-full place-items-center rounded-full bg-deep">
            <VbMark class="w-[56%] brightness-0 invert" />
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.bento-dot { position: absolute; width: 6px; height: 6px; background: var(--color-ink); }
.bento-label {
  position: absolute; font-family: var(--font-mono); font-size: 0.55rem; letter-spacing: 0.06em;
  text-transform: uppercase; color: rgb(10 31 20 / 0.6); white-space: nowrap; padding-block: 4px;
}
.word :deep(.ch) { display: inline-block; }
</style>
