<script setup lang="ts">
import { gsap } from 'gsap'

/*
 * The Venture Built loader, shared by the website and the Hub:
 * 1. four corner dots sit at the viewport corners, counter at 000 %
 * 2. dots sweep in (with a slight twist) to a small square around the centre
 * 3. guide lines run out from that square across the whole screen, the logo draws in
 * 4. at 100 % the frame opens into a wide rectangle, logo settles
 * 5. the panel wipes up from the bottom, revealing the page underneath
 * `ready`: while false, the loader holds at 90 % after step 3 and only finishes once the page is ready.
 */
const props = withDefaults(defineProps<{ ready?: boolean }>(), { ready: true })
const emit = defineEmits<{ start: []; reveal: []; done: [] }>()
const root = ref<HTMLElement | null>(null)
const count = ref('000')
const done = ref(false)

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const finish = () => { done.value = true; emit('reveal'); emit('done') }
    if (props.ready) finish(); else { const stop = watch(() => props.ready, r => { if (r) { stop(); finish() } }) }
    return
  }
  emit('start')
  const el = root.value!
  const dots = el.querySelectorAll<HTMLElement>('.pl-dot')
  const [lt, lb, ll, lr] = el.querySelectorAll<HTMLElement>('.pl-line')
  const vw = () => document.documentElement.clientWidth
  const vh = () => window.innerHeight
  const small = Math.max(92, Math.min(150, vw() * 0.085))

  const st = { w: vw() - 28, h: vh() - 28, rot: 0, lines: 0 }
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
  const apply = () => {
    const cx = vw() / 2, cy = vh() / 2
    const r = (st.rot * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r)
    corners.forEach(([sx, sy], i) => {
      const x = (sx * st.w) / 2, y = (sy * st.h) / 2
      dots[i].style.transform = `translate(${cx + x * c - y * s - 3}px, ${cy + x * s + y * c - 3}px)`
    })
    lt.style.transform = `translateY(${cy - st.h / 2}px) scaleX(${st.lines})`
    lb.style.transform = `translateY(${cy + st.h / 2}px) scaleX(${st.lines})`
    ll.style.transform = `translateX(${cx - st.w / 2}px) scaleY(${st.lines})`
    lr.style.transform = `translateX(${cx + st.w / 2}px) scaleY(${st.lines})`
  }
  apply()
  el.classList.add('is-ready')

  const counter = { v: 0 }
  const show = () => (count.value = String(Math.round(counter.v)).padStart(3, '0'))
  const tl = gsap.timeline({ onUpdate: apply })
  tl.from(dots, { opacity: 0, duration: 0.3, stagger: 0.05 })
    .from(el.querySelector('.pl-count'), { opacity: 0, y: 6, duration: 0.4 }, 0)
    .to(counter, { v: 90, duration: 2.5, ease: 'power1.inOut', onUpdate: show }, 0.1)
    // 2. sweep in with a twist
    .to(st, { w: small, h: small, duration: 1.25, ease: 'power3.inOut' }, 0.25)
    .to(st, { keyframes: { rot: [0, 14, 0] }, duration: 1.25, ease: 'power1.inOut' }, 0.25)
    // 3. lines + logo draw
    .to(st, { lines: 1, duration: 0.8, ease: 'power2.out' }, 1.15)
    .fromTo(el.querySelector('.pl-logo'), { clipPath: 'circle(0% at 30% 60%)', rotate: -35, scale: 0.7 },
      { clipPath: 'circle(80% at 50% 50%)', rotate: 0, scale: 1, duration: 1.1, ease: 'power3.out' }, 1.25)
    // hold here until the page is ready
    .add(() => { if (!props.ready) tl.pause() }, 2.6)
    .to(counter, { v: 100, duration: 0.25, ease: 'power1.out', onUpdate: show }, 2.6)
    // 4. open the frame
    .to(st, { w: () => vw() * 0.38, h: () => vh() * 0.38, duration: 0.9, ease: 'power3.inOut' }, 2.85)
    .to(el.querySelector('.pl-logo'), { scale: 0.62, duration: 0.9, ease: 'power3.inOut' }, 2.85)
    .to(el.querySelector('.pl-count'), { opacity: 0, duration: 0.3 }, 2.9)
    // 5. wipe up
    .add(() => emit('reveal'), 3.55)
    .to(el, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.05, ease: 'expo.inOut' }, 3.5)
    .add(() => { done.value = true; emit('done') })
  watch(() => props.ready, r => { if (r && tl.paused()) tl.play() })

  const onResize = () => apply()
  window.addEventListener('resize', onResize)
  tl.eventCallback('onComplete', () => window.removeEventListener('resize', onResize))
})
</script>

<template>
  <div v-if="!done" ref="root" class="pl fixed inset-0 z-[100] overflow-hidden bg-brand text-ink" style="clip-path: inset(0% 0% 0% 0%)" aria-hidden="true">
    <span class="pl-line pl-line--h" /><span class="pl-line pl-line--h" />
    <span class="pl-line pl-line--v" /><span class="pl-line pl-line--v" />
    <span class="pl-dot left-3 top-3" /><span class="pl-dot right-3 top-3" />
    <span class="pl-dot bottom-3 right-3" /><span class="pl-dot bottom-3 left-3" />
    <div class="pl-logo absolute left-1/2 top-1/2 -ml-[2.6rem] -mt-[2.6rem] size-[5.2rem]" style="clip-path: circle(0% at 30% 60%)">
      <VbMark class="size-full object-contain brightness-0" />
    </div>
    <span class="pl-count absolute bottom-5 left-1/2 -translate-x-1/2 font-hand text-xl tabular-nums">{{ count }} %</span>
  </div>
</template>

<style scoped>
.pl-dot { position: absolute; width: 6px; height: 6px; background: currentColor; }
.pl.is-ready .pl-dot { left: 0; top: 0; right: auto; bottom: auto; }
.pl-line { position: absolute; left: 0; top: 0; background: rgb(10 31 20 / 0.14); transform: scale(0); }
.pl-line--h { width: 100vw; height: 1px; transform-origin: 50% 0; }
.pl-line--v { height: 100vh; width: 1px; transform-origin: 0 50%; }
</style>
