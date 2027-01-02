<script setup lang="ts">
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

const overview = [
  { label: 'OAU Chapter', to: '/location/oau' },
  { label: 'Join Us', to: '/join-us' },
  { label: 'Join the Team', to: '/join-team' },
  { label: 'Campus Ambassador', to: '/campus-ambassador' },
  { label: 'Creatives', to: '/creatives' },
  { label: 'Problems', to: '/problems-to-solve' },
  { label: 'Investors', to: '/investor-network' },
  { label: 'Partners', to: '/partners' },
]
const socials = [
  { label: 'LinkedIn', href: 'https://www.linkedin.com/company/venturebuiltclub' },
  { label: 'Instagram', href: 'https://www.instagram.com/venturebuiltclub' },
  { label: 'X', href: 'https://x.com/thevbclub' },
]

const root = ref<HTMLElement | null>(null)
const pixels = ref<HTMLCanvasElement | null>(null)
let cleanup = () => {}
onBeforeUnmount(() => cleanup())

/* Pixel dissolve: the page colour breaks into squares at the footer's top edge as you arrive. */
function dissolve(c: HTMLCanvasElement, trigger: HTMLElement) {
  const ctx = c.getContext('2d')!
  const seeds: number[] = []
  const draw = (p: number) => {
    const dpr = Math.min(window.devicePixelRatio, 2)
    const W = c.clientWidth, H = c.clientHeight
    c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const s = Math.max(10, W / 90), cols = Math.ceil(W / s), rows = Math.ceil(H / s)
    while (seeds.length < cols * rows) seeds.push(Math.random())
    ctx.fillStyle = '#F2F4F1'
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const depth = r / rows // 0 top → 1 bottom
      if (seeds[r * cols + k] > (1 - depth) * (0.3 + 0.7 * p)) continue
      ctx.fillRect(k * s, r * s, s - 0.5, s - 0.5)
    }
  }
  draw(1)
  const st = ScrollTrigger.create({ trigger, start: 'top bottom', end: 'top 40%', scrub: true, onUpdate: s => draw(1 - s.progress) })
  return () => st.kill()
}

onMounted(() => {
  const offs: (() => void)[] = []
  if (pixels.value && root.value && !prefersReducedMotion()) offs.push(dissolve(pixels.value, root.value))
  const tw = gsap.from(root.value!.querySelectorAll('.f-card'), { y: 60, opacity: 0, duration: 1, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: root.value, start: 'top 70%' } })
  cleanup = () => { offs.forEach(f => f()); tw.scrollTrigger?.kill(); tw.kill() }
})
</script>

<template>
  <footer ref="root" class="f-bg relative overflow-hidden text-ink">
    <canvas ref="pixels" class="pointer-events-none absolute inset-x-0 top-0 h-[22vh] w-full" aria-hidden="true" />

    <div class="relative mx-auto w-[min(92vw,640px)] py-[8vh] md:w-[35vw] md:min-w-[520px]">
      <div class="f-card relative rounded-[clamp(12px,1vw,18px)] bg-white px-6 py-[10vh] text-center">
        <span class="f-dot left-3 top-3" /><span class="f-dot right-3 top-3" /><span class="f-dot bottom-3 left-3" /><span class="f-dot bottom-3 right-3" />
        <h2 class="text-[clamp(1.8rem,2.3vw,3rem)] font-medium">Your next step starts here</h2>
        <p class="mt-1 font-hand text-[clamp(1.1rem,1.25vw,1.6rem)]">Free to join, no fees, no equity</p>
        <div class="mt-6 flex flex-wrap justify-center gap-2">
          <CtaLink to="/community" variant="ink" class="cta--sm">Join the Community</CtaLink>
          <CtaLink to="/apply" variant="ghost" class="cta--sm">Apply for the Cohort</CtaLink>
        </div>
      </div>
      <div class="f-card mt-1.5 grid gap-4 rounded-[clamp(12px,1vw,18px)] bg-white px-5 py-4 text-[12px] sm:grid-cols-[1fr_auto]">
        <div>
          <ul class="flex flex-wrap gap-x-4 gap-y-1">
            <li v-for="l in overview" :key="l.to"><NuxtLink :to="l.to" class="hover:text-deep">{{ l.label }}</NuxtLink></li>
          </ul>
          <p class="mt-2 flex flex-wrap gap-x-4 text-ink/60">
            <a href="mailto:venturebuiltclub@gmail.com" class="hover:text-deep">venturebuiltclub@gmail.com</a>
            <a href="tel:+2348052686184" class="hover:text-deep">+234 805 268 6184</a>
          </p>
        </div>
        <div class="sm:text-right">
          <p class="flex gap-3 sm:justify-end"><a v-for="s in socials" :key="s.label" :href="s.href" target="_blank" rel="noopener" class="hover:text-deep">{{ s.label }}</a></p>
          <p class="mt-2 text-ink/50">© {{ new Date().getFullYear() }} Venture Built · OAU, Ile-Ife</p>
        </div>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.f-bg {
  background-color: #A9C9EE;
  background-image: repeating-linear-gradient(135deg, rgb(255 255 255 / 0.13) 0 1px, transparent 1px 4px);
}
.f-dot { position: absolute; width: 5px; height: 5px; background: var(--color-ink); }
</style>
