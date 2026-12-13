<script setup lang="ts">
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

const root = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const count = ref(0)
let raf = 0
let off: (() => void) | undefined
onBeforeUnmount(() => { cancelAnimationFrame(raf); off?.() })

const COLORS = ['#00B465', '#5FD497', '#B9E86A', '#F2876B', '#F2C46D', '#BFE3F2', '#A9C2AB', '#A9C9D6']

/* A clock face that fills with confetti: pieces drop in and settle at the bottom of the dial. */
function clock(c: HTMLCanvasElement) {
  const ctx = c.getContext('2d')!
  let S = 0, R = 0
  type P = { x: number; y: number; vx: number; vy: number; s: number; a: number; va: number; k: number; col: string }
  const ps: P[] = []
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio, 2)
    S = c.offsetWidth * dpr; c.width = c.height = S; R = S * 0.46
  }
  resize()
  const spawn = (n: number) => {
    for (let i = 0; i < n; i++) {
      const s = S * (0.022 + Math.random() * 0.02)
      ps.push({ x: S / 2 + (Math.random() - 0.5) * R * 1.2, y: S / 2 - R * (Math.random() * 0.6), vx: (Math.random() - 0.5) * 2, vy: Math.random() * 2,
        s, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.2, k: Math.floor(Math.random() * 3), col: COLORS[Math.floor(Math.random() * COLORS.length)] })
    }
  }
  let visible = false
  const st = ScrollTrigger.create({ trigger: c, start: 'top bottom', end: 'bottom top', onToggle: (s) => { visible = s.isActive } })
  // Clock hands as solid bars: [angle, length, half-width]. Recomputed every step from the real time.
  const hands = () => {
    const now = new Date(), sec = now.getSeconds() + now.getMilliseconds() / 1000
    const min = now.getMinutes() + sec / 60, hr = (now.getHours() % 12) + min / 60
    return [
      [(hr / 12) * Math.PI * 2, R * 0.5, S * 0.007],
      [(min / 60) * Math.PI * 2, R * 0.75, S * 0.005],
      [(sec / 60) * Math.PI * 2, R * 0.82, S * 0.004],
    ] as const
  }
  const prev: number[] = []
  const pushByHands = (p: P) => {
    hands().forEach(([a, len, hw], k) => {
      const dx = Math.sin(a), dy = -Math.cos(a) // along the hand
      const px = p.x - S / 2, py = p.y - S / 2
      const t = Math.max(0, Math.min(len, px * dx + py * dy))
      const nx = px - dx * t, ny = py - dy * t, d = Math.hypot(nx, ny) || 0.001
      const min = p.s * 1.05 + hw
      if (d >= min) return
      // shove the piece clear of the bar, and carry it along with the hand's sweep
      p.x += (nx / d) * (min - d); p.y += (ny / d) * (min - d)
      const da = prev[k] === undefined ? 0 : Math.max(0, a - prev[k])
      const tx = Math.cos(a), ty = Math.sin(a) // clockwise tangent on screen
      if (nx * tx + ny * ty > 0) { p.vx += tx * da * t * 1.2; p.vy += ty * da * t * 1.2; p.va += 0.02 }
    })
  }
  const step = () => {
    const g = S * 0.0009
    for (const p of ps) {
      p.vy += g; p.x += p.vx; p.y += p.vy; p.a += p.va
      const dx = p.x - S / 2, dy = p.y - S / 2, d = Math.hypot(dx, dy), lim = R * 0.93 - p.s
      if (d > lim) {
        const nx = dx / d, ny = dy / d
        p.x = S / 2 + nx * lim; p.y = S / 2 + ny * lim
        const dot = p.vx * nx + p.vy * ny
        p.vx = (p.vx - 1.4 * dot * nx) * 0.7; p.vy = (p.vy - 1.4 * dot * ny) * 0.7; p.va *= 0.8
      }
    }
    for (const p of ps) pushByHands(p)
    hands().forEach(([a], k) => { prev[k] = a })
    // cheap pairwise push so pieces pile up instead of overlapping
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j], dx = b.x - a.x, dy = b.y - a.y, min = (a.s + b.s) * 0.85, d2 = dx * dx + dy * dy
      if (d2 < min * min && d2 > 0.01) {
        const d = Math.sqrt(d2), push = (min - d) / 2, nx = dx / d, ny = dy / d
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push
        a.vx *= 0.96; a.vy *= 0.96; b.vx *= 0.96; b.vy *= 0.96
      }
    }
  }
  const draw = () => {
    ctx.clearRect(0, 0, S, S)
    ctx.save(); ctx.translate(S / 2, S / 2)
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill()
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2, l = i % 5 ? R * 0.05 : R * 0.1
      ctx.strokeStyle = '#0A1F14'; ctx.lineWidth = i % 5 ? S * 0.003 : S * 0.006
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * (R * 0.94), Math.sin(a) * (R * 0.94)); ctx.lineTo(Math.cos(a) * (R * 0.94 - l), Math.sin(a) * (R * 0.94 - l)); ctx.stroke()
    }
    ctx.restore()
    for (const p of ps) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.col; ctx.beginPath()
      if (p.k === 0) ctx.rect(-p.s, -p.s, p.s * 2, p.s * 2)
      else if (p.k === 1) ctx.arc(0, 0, p.s, 0, Math.PI * 2)
      else { ctx.moveTo(0, -p.s * 1.2); ctx.lineTo(p.s * 1.1, p.s); ctx.lineTo(-p.s * 1.1, p.s) }
      ctx.fill(); ctx.restore()
    }
    const now = new Date(), sec = now.getSeconds() + now.getMilliseconds() / 1000
    const min = now.getMinutes() + sec / 60, hr = (now.getHours() % 12) + min / 60
    const hand = (a: number, len: number, w: number, col: string) => {
      ctx.save(); ctx.translate(S / 2, S / 2); ctx.rotate(a); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -len); ctx.stroke(); ctx.restore()
    }
    hand((hr / 12) * Math.PI * 2, R * 0.5, S * 0.014, '#0A1F14')
    hand((min / 60) * Math.PI * 2, R * 0.75, S * 0.01, '#0A1F14')
    hand((sec / 60) * Math.PI * 2, R * 0.82, S * 0.004, '#F2876B')
  }
  let last = 0
  const loop = (t: number) => {
    raf = requestAnimationFrame(loop)
    if (!visible || t - last < 30) return
    last = t; step(); draw()
  }
  // start full: drop the pieces in and let them settle before the first frame is shown
  spawn(150)
  for (let i = 0; i < 420; i++) step()
  raf = requestAnimationFrame(loop)
  draw()
  window.addEventListener('resize', resize)
  return () => { window.removeEventListener('resize', resize); st.kill() }
}

useMotion(root, () => {
  if (canvas.value && !prefersReducedMotion()) off = clock(canvas.value)
  const o = { v: 0 }
  gsap.to(o, { v: 34, duration: 1.6, ease: 'power2.out', onUpdate: () => (count.value = Math.round(o.v)), scrollTrigger: { trigger: root.value, start: 'top 70%' } })
  gsap.from('.cnt-card', { y: 60, opacity: 0, stagger: 0.12, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: root.value, start: 'top 75%' } })
})
</script>

<template>
  <section ref="root" class="bg-grid relative px-[1.6vw] py-[10vh]">
    <div class="grid gap-3 md:h-[86vh] md:grid-cols-[1fr_36%]">
      <div class="cnt-card flex flex-col rounded-[clamp(16px,1.4vw,24px)] bg-white p-6 md:p-[1.6vw]">
        <h2 class="max-w-[14ch] text-[clamp(1.8rem,2.3vw,3rem)] font-medium leading-[1.05]">Ready to start building?</h2>
        <p class="mt-3 max-w-[30ch] text-[clamp(0.95rem,1vw,1.2rem)] font-medium leading-snug text-ink/75">Free to join. No fees, no equity. Start in the Community today.</p>
        <CtaLink to="/community" variant="ink" class="mt-10 md:mt-auto">Join the Community</CtaLink>
      </div>
      <div class="cnt-card relative flex flex-col overflow-hidden rounded-[clamp(16px,1.4vw,24px)] bg-steel p-6 md:p-[1.6vw]">
        <div class="flex items-start gap-3">
          <p class="text-[clamp(5rem,7.5vw,10rem)] font-semibold leading-[0.8] tracking-[-0.06em] tabular-nums">{{ count }}</p>
          <div class="pt-1">
            <p class="text-[clamp(1.1rem,1.4vw,1.8rem)] font-medium leading-none">investors</p>
            <p class="font-hand text-[clamp(1rem,1.1vw,1.4rem)]">already in the network</p>
          </div>
        </div>
        <canvas ref="canvas" class="mx-auto mt-auto aspect-square w-[min(100%,46vh)]" aria-hidden="true" />
      </div>
    </div>
  </section>
</template>
