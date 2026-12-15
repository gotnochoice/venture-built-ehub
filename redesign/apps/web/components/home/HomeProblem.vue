<script setup lang="ts">
import { gsap } from 'gsap'

const pains = [
  'No co-founder yet', 'Where do I even start?', 'Is this idea any good?', 'Who has built this before?',
  'Lectures vs. building', 'No one to pitch to', 'How do investors think?', 'Chasing feedback',
  'Too early to apply anywhere', 'Did anyone reply?', 'Which problem is real?',
]
const root = ref<HTMLElement | null>(null)

useMotion(root, () => {
  const mm = gsap.matchMedia()
  mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
    // 1. the card rises inset from below and grows to full bleed as it arrives
    gsap.fromTo('.p-card',
      { clipPath: 'inset(9% 4% 0% 4% round 22px 22px 22px 22px)' },
      { clipPath: 'inset(0% 0% 0% 0% round 0px 0px 0px 0px)', ease: 'none',
        scrollTrigger: { trigger: root.value, start: 'top bottom', end: 'top top', scrub: true } })

    // 2. pinned: frame opens, brackets split, pills fade in from blurred grey to sharp white
    const tl = gsap.timeline({
      scrollTrigger: { trigger: root.value, start: 'top top', end: '+=2200', pin: true, scrub: 0.6 },
    })
    tl.fromTo('.p-frame', { left: '27%', right: '27%', top: '40%', bottom: '40%' },
      { left: '2.2%', right: '2.2%', top: '11%', bottom: '9%', duration: 1.2, ease: 'power2.inOut' })
      .from('.pain', {
        height: 0, marginTop: 0, opacity: 0, filter: 'blur(6px)', backgroundColor: 'rgba(255,255,255,0.25)',
        duration: 0.5, stagger: 0.12, ease: 'power2.out',
      }, 0.15)
      .to({}, { duration: 0.6 })
      // 3. exit: the card pulls back in and lifts off the green section underneath
      .set(root.value, { backgroundColor: 'var(--color-brand)' })
      .to('.p-card', { clipPath: 'inset(0% 2.5% 7% 2.5% round 0px 0px 26px 26px)', duration: 0.6, ease: 'power2.inOut' })
  })
})
</script>

<template>
  <section ref="root" class="relative z-40 h-[100svh] bg-paper">
    <div class="p-card absolute inset-0 overflow-hidden bg-[#1b211d] text-white">
      <!-- soft, out-of-focus "photo": a seated figure shape behind frosted glass -->
      <div class="pointer-events-none absolute inset-0 opacity-90" aria-hidden="true">
        <div class="absolute left-1/2 top-[8%] size-[34vw] -translate-x-1/2 rounded-full bg-[#0c100e] blur-[70px]" />
        <div class="absolute left-1/2 top-[45%] h-[70vh] w-[62vw] -translate-x-1/2 rounded-[45%] bg-[#0f1411] blur-[80px]" />
        <div class="absolute -left-[10%] top-0 h-full w-[40%] bg-[#2a332d] blur-[90px]" />
        <div class="absolute -right-[10%] top-[10%] h-full w-[35%] bg-[#26302a] blur-[90px]" />
      </div>
      <span class="absolute inset-y-0 left-[26.5%] w-px bg-white/6" /><span class="absolute inset-y-0 right-[26.5%] w-px bg-white/6" />

      <div class="p-frame absolute left-[2.2%] right-[2.2%] top-[11%] bottom-[9%]">
        <span class="absolute inset-x-[-100vw] top-0 h-px bg-white/8" /><span class="absolute inset-x-[-100vw] bottom-0 h-px bg-white/8" />
        <span class="p-dot -left-[3px] -top-[3px]" /><span class="p-dot -right-[3px] -top-[3px]" />
        <span class="p-dot -bottom-[3px] -left-[3px]" /><span class="p-dot -bottom-[3px] -right-[3px]" />

        <div class="flex h-full items-center justify-between gap-[1.5vw] px-[2.4vw]">
          <h2 class="self-start whitespace-nowrap pt-[2vh] text-[clamp(1.6rem,2.3vw,3rem)] font-medium leading-[1.05]">
            Too many things<br>pulling you away
          </h2>
          <div class="flex items-stretch gap-[0.5vw]">
            <span class="self-start text-[clamp(1.6rem,2.3vw,3rem)] font-light leading-none">(</span>
            <ul class="grid w-[clamp(18rem,27vw,34rem)] grid-cols-2 content-center gap-x-1.5">
              <li v-for="(p, i) in pains" :key="p" class="pain mt-1.5 flex h-[clamp(1.8rem,2.3vw,2.9rem)] items-center justify-center overflow-hidden whitespace-nowrap rounded-full bg-white px-3 text-[clamp(0.7rem,0.88vw,1.05rem)] font-medium text-ink"
                :class="i === pains.length - 1 && 'col-span-2 mx-auto'">{{ p }}</li>
            </ul>
            <span class="self-end text-[clamp(1.6rem,2.3vw,3rem)] font-light leading-none">)</span>
          </div>
          <p class="self-end whitespace-nowrap pb-[2vh] text-right text-[clamp(1.6rem,2.3vw,3rem)] font-medium leading-[1.05]">
            from building what<br>actually matters
          </p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.p-dot { position: absolute; width: 5px; height: 5px; background: #fff; }
@media (max-width: 767px) {
  .p-frame .flex { flex-direction: column; justify-content: center; gap: 1.5rem; }
  .p-frame h2, .p-frame p { white-space: normal; align-self: flex-start; text-align: left; }
}
</style>
