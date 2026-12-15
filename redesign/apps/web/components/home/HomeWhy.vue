<script setup lang="ts">
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'

const root = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
let raf = 0
onBeforeUnmount(() => cancelAnimationFrame(raf))

/* Pixel mosaic: lighter squares drift in and out, denser toward the bottom */
function startMosaic(c: HTMLCanvasElement) {
  const ctx = c.getContext('2d')!
  let cols = 0, rows = 0, size = 0
  let cur: Float32Array, target: Float32Array
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio, 2)
    c.width = c.offsetWidth * dpr; c.height = c.offsetHeight * dpr
    size = Math.max(36, c.width / 22)
    cols = Math.ceil(c.width / size); rows = Math.ceil(c.height / size)
    cur = new Float32Array(cols * rows); target = new Float32Array(cols * rows)
    for (let i = 0; i < cur.length; i++) cur[i] = target[i] = pickAlpha(Math.floor(i / cols))
  }
  const pickAlpha = (r: number) => {
    const depth = r / Math.max(1, rows - 1) // 0 top → 1 bottom
    return Math.random() < 0.25 + depth * 0.55 ? Math.random() * (0.12 + depth * 0.32) : 0
  }
  let visible = true
  const st = ScrollTrigger.create({ trigger: c, start: 'top bottom', end: 'bottom top', onToggle: s => (visible = s.isActive) })
  let last = 0
  const draw = (t: number) => {
    raf = requestAnimationFrame(draw)
    if (!visible || t - last < 33) return
    last = t
    for (let n = 0; n < Math.ceil(cur.length / 40); n++) {
      const i = Math.floor(Math.random() * cur.length)
      target[i] = pickAlpha(Math.floor(i / cols))
    }
    ctx.clearRect(0, 0, c.width, c.height)
    for (let i = 0; i < cur.length; i++) {
      cur[i] += (target[i] - cur[i]) * 0.08
      if (cur[i] < 0.01) continue
      ctx.fillStyle = `rgba(255,255,255,${cur[i]})`
      ctx.fillRect((i % cols) * size, Math.floor(i / cols) * size, size, size)
    }
  }
  resize()
  raf = requestAnimationFrame(draw)
  window.addEventListener('resize', resize)
  return () => { window.removeEventListener('resize', resize); st.kill() }
}

let stopMosaic: (() => void) | undefined
onBeforeUnmount(() => stopMosaic?.())

useMotion(root, () => {
  if (!prefersReducedMotion() && canvas.value) stopMosaic = startMosaic(canvas.value)

  const split = SplitText.create('.why-title', { type: 'lines', mask: 'lines' })
  gsap.from(split.lines, {
    yPercent: 105, duration: 1.1, ease: 'expo.out', stagger: 0.08,
    scrollTrigger: { trigger: '.why-title', start: 'top 80%' },
  })
  gsap.fromTo('.why-frame', { y: '28vh', scale: 0.9 }, {
    y: 0, scale: 1, ease: 'none',
    scrollTrigger: { trigger: '.why-frame', start: 'top bottom', end: 'top 25%', scrub: true },
  })
  gsap.from('.why-frame [data-pop]', {
    opacity: 0, y: 14, stagger: 0.05, duration: 0.6, ease: 'power3.out',
    scrollTrigger: { trigger: '.why-frame', start: 'top 55%' },
  })
  gsap.from('.why-cta', { y: 20, opacity: 0, duration: 0.7, ease: 'power3.out', scrollTrigger: { trigger: '.why-frame', start: 'bottom 85%' } })
})
</script>

<template>
  <section ref="root" class="relative bg-paper pb-[14vh]">
    <div class="absolute inset-x-0 top-0 h-[125vh] bg-brand">
      <canvas ref="canvas" class="absolute inset-0 size-full" aria-hidden="true" />
    </div>

    <div class="relative pt-[30vh] text-center">
      <h2 class="why-title mx-auto px-5 text-[clamp(2rem,3.3vw,4.4rem)] font-medium">That's why Venture Built exists</h2>

      <div class="why-frame relative mx-auto mt-[9vh] w-[min(92vw,1200px)] md:w-[62vw]">
        <!-- multi-colour frame -->
        <div class="relative overflow-hidden rounded-[clamp(18px,2vw,30px)] p-[clamp(10px,1vw,16px)] shadow-[0_40px_80px_-40px_rgba(1,76,42,0.45)]">
          <div class="absolute inset-0 grid grid-cols-3 grid-rows-2" aria-hidden="true">
            <span class="bg-sky" /><span class="bg-lime" /><span class="bg-coral" />
            <span class="col-span-2 bg-sage" /><span class="bg-sand" />
          </div>

          <!-- Hub dashboard mock -->
          <div class="relative grid grid-cols-[44px_1fr] overflow-hidden rounded-[clamp(12px,1.3vw,20px)] bg-white text-left text-ink md:grid-cols-[56px_1fr]">
            <aside class="flex flex-col items-center gap-3 border-r border-ink/8 py-4">
              <VbMark class="size-6" />
              <span v-for="n in 6" :key="n" class="size-4 rounded-[5px]" :class="n === 1 ? 'bg-ink' : 'bg-ink/12'" />
            </aside>
            <div class="p-4 md:p-6">
              <div class="flex items-center justify-between">
                <p class="label-mono text-ink/45">Hub · Dashboard</p>
                <span data-pop class="rounded-full bg-brand px-3 py-1 text-xs font-medium">Cohort 4 · Week 6</span>
              </div>
              <p data-pop class="mt-3 text-center text-[clamp(1rem,1.5vw,1.6rem)] font-medium">Welcome back, Tolu</p>
              <div class="mt-4 grid gap-3 sm:grid-cols-3">
                <div data-pop class="rounded-xl bg-paper p-3">
                  <p class="text-xs text-ink/55">Learning</p>
                  <p class="mt-1 text-sm font-semibold">Problem Validation</p>
                  <div class="mt-3 h-1.5 rounded bg-ink/10"><div class="h-1.5 w-3/4 rounded bg-brand" /></div>
                </div>
                <div data-pop class="rounded-xl bg-paper p-3">
                  <p class="text-xs text-ink/55">Next session</p>
                  <p class="mt-1 text-2xl font-medium">Thu <span class="text-sm text-ink/55">7:00 pm</span></p>
                  <p class="text-xs">Founder AMA · Lagos</p>
                </div>
                <div data-pop class="rounded-xl bg-paper p-3">
                  <p class="text-xs text-ink/55">My Journey</p>
                  <p class="mt-1 text-2xl font-medium">11 <span class="text-sm text-ink/55">milestones</span></p>
                  <div class="mt-1 flex gap-1"><span v-for="n in 8" :key="n" class="h-1.5 flex-1 rounded" :class="n < 6 ? 'bg-deep' : 'bg-ink/10'" /></div>
                </div>
              </div>
              <p class="mt-5 text-sm font-semibold">Recent sessions</p>
              <div class="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
                <div v-for="(s, i) in ['Talk to 10 users', 'Pricing your MVP', 'Pitch clinic', 'Meet the investors']" :key="s" data-pop
                  class="flex aspect-[4/3] flex-col justify-between rounded-lg p-2.5 text-xs" :class="i % 2 ? 'bg-paper' : 'bg-ink text-white'">
                  <span class="font-medium">{{ s }}</span>
                  <span class="flex items-end gap-px opacity-60"><span v-for="b in 18" :key="b" class="w-[3px] bg-current" :style="{ height: `${3 + ((b * 7 + i * 5) % 11)}px` }" /></span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="why-cta relative -mt-6 flex justify-center">
          <div class="rounded-full border border-white/70 bg-white/40 p-1.5 backdrop-blur">
            <CtaLink to="/join-us" variant="ink">Join Venture Built</CtaLink>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
