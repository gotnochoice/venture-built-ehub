<script setup lang="ts">
import { gsap } from 'gsap'

/** Numbered cards with a coloured top and a giant white numeral that drifts as you scroll (roadmap motif). */
const props = withDefaults(defineProps<{
  items: readonly { number: string; title: string; body: string }[]
  colors?: string[]
  cols?: string
}>(), { colors: () => ['bg-brand-300', 'bg-sand', 'bg-sky', 'bg-coral', 'bg-lime', 'bg-steel'], cols: 'sm:grid-cols-2 lg:grid-cols-4' })

const root = ref<HTMLElement | null>(null)
useMotion(root, () => {
  if (prefersReducedMotion()) return
  gsap.fromTo('.nc-card', { y: 80, rotateX: 30, opacity: 0, transformOrigin: '50% 100%' }, {
    y: 0, rotateX: 0, opacity: 1, duration: 1, ease: 'expo.out', stagger: 0.09,
    scrollTrigger: { trigger: root.value, start: 'top 82%' },
  })
  gsap.utils.toArray<HTMLElement>('.nc-num').forEach((n, i) => {
    gsap.fromTo(n, { yPercent: 35 + i * 6 }, { yPercent: -20, ease: 'none', scrollTrigger: { trigger: n, start: 'top bottom', end: 'bottom top', scrub: true } })
  })
})
</script>

<template>
  <div ref="root" class="grid gap-[clamp(8px,0.7vw,14px)] [perspective:1400px]" :class="cols">
    <article v-for="(c, i) in items" :key="c.number" class="nc-card group flex flex-col overflow-hidden rounded-[clamp(12px,1vw,18px)] bg-white">
      <div class="relative h-[clamp(120px,9vw,180px)] overflow-hidden" :class="colors[i % colors.length]">
        <span class="nc-num absolute -left-[2%] top-0 text-[clamp(8rem,11vw,14rem)] font-semibold leading-[0.8] tracking-[-0.08em] text-white">{{ c.number }}</span>
      </div>
      <div class="flex flex-1 flex-col p-[clamp(14px,1.2vw,22px)]">
        <h3 class="text-[clamp(1.1rem,1.3vw,1.6rem)] font-semibold leading-tight tracking-tight">{{ c.title }}</h3>
        <p class="mt-2 text-[clamp(0.85rem,0.9vw,1.05rem)] leading-relaxed text-ink/70">{{ c.body }}</p>
      </div>
    </article>
  </div>
</template>
