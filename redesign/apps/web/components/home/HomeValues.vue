<script setup lang="ts">
import { gsap } from 'gsap'
import { SplitText } from 'gsap/SplitText'

const values = [
  { w: 'Grit', d: 'You keep going when it gets hard.' },
  { w: 'Spike', d: "One thing you're unusually good at." },
  { w: 'Drive', d: 'You act without waiting to be asked.' },
]
const root = ref<HTMLElement | null>(null)
useMotion(root, () => {
  gsap.utils.toArray<HTMLElement>('.v-word').forEach((el, i) => {
    const s = SplitText.create(el, { type: 'chars', mask: 'chars' })
    gsap.from(s.chars, { yPercent: 105, stagger: 0.04, duration: 1, ease: 'expo.out', delay: i * 0.1, scrollTrigger: { trigger: el, start: 'top 85%' } })
  })
})
</script>

<template>
  <section ref="root" class="bg-grid-dark bg-deep py-24 text-white md:py-36">
    <div class="container-x grid gap-12 md:grid-cols-12">
      <div class="md:col-span-5">
        <p class="eyebrow-hand text-brand-300">Who it's for</p>
        <h2 class="mt-3 text-4xl md:text-6xl">Potential isn't defined by what you've already built.</h2>
        <p class="mt-6 max-w-md text-white/70">You might have an idea, a problem you care about, a skill to put to use, or a hunger to understand how ambitious products get built. You don't need a startup, a finished product or a co-founder.</p>
      </div>
      <ul class="grid gap-8 md:col-span-6 md:col-start-7">
        <li v-for="v in values" :key="v.w" class="border-t border-white/15 pt-4">
          <p class="v-word text-[18vw] font-semibold uppercase leading-[0.85] tracking-tighter text-brand md:text-[8.5rem]">{{ v.w }}</p>
          <p class="mt-2 text-lg text-white/75">{{ v.d }}</p>
        </li>
      </ul>
    </div>
  </section>
</template>
