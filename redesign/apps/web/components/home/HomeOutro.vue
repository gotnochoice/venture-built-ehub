<script setup lang="ts">
import { gsap } from 'gsap'

const words = [
  { w: 'Built', y: 10 }, { w: 'by', y: -30 }, { w: 'students,', y: 20 },
  { w: 'backed', y: -10 }, { w: 'by', y: 30 }, { w: 'builders.', y: -20 },
]
const root = ref<HTMLElement | null>(null)
useMotion(root, () => {
  gsap.utils.toArray<HTMLElement>('.o-word').forEach((el, i) => {
    gsap.fromTo(el,
      { x: (i % 2 ? 1 : -1) * gsap.utils.random(80, 260), y: gsap.utils.random(-120, 120), rotate: gsap.utils.random(-20, 20), opacity: 0 },
      { x: 0, y: 0, rotate: 0, opacity: 1, ease: 'none', scrollTrigger: { trigger: root.value, start: 'top 90%', end: 'center 55%', scrub: 0.6 } })
  })
})
</script>

<template>
  <section ref="root" class="overflow-hidden bg-paper py-24 md:py-40">
    <p class="container-x flex flex-wrap items-center justify-center gap-x-[3vw] gap-y-2 text-[11vw] font-semibold leading-none tracking-tighter md:text-[7vw]">
      <span v-for="(o, i) in words" :key="i" class="o-word inline-block" :style="{ marginTop: `${o.y}px` }"
        :class="i === 2 || i === 5 ? 'text-deep' : ''">{{ o.w }}</span>
    </p>
  </section>
</template>
