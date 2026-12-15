<script setup lang="ts">
import { gsap } from 'gsap'
import { SplitText } from 'gsap/SplitText'

/** Heading in a left column, paragraphs on the right that rise line by line (home "What is" motif). */
defineProps<{ id?: string; eyebrow?: string; heading: string; body?: readonly string[]; dark?: boolean }>()
const root = ref<HTMLElement | null>(null)
useMotion(root, () => {
  if (prefersReducedMotion()) return
  gsap.from('.pb-head > *', { y: 30, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.08, scrollTrigger: { trigger: root.value, start: 'top 75%' } })
  root.value!.querySelectorAll<HTMLElement>('.pb-p').forEach((p) => {
    const s = SplitText.create(p, { type: 'lines', mask: 'lines' })
    gsap.from(s.lines, { yPercent: 105, duration: 0.9, ease: 'expo.out', stagger: 0.05, scrollTrigger: { trigger: p, start: 'top 85%' } })
  })
})
</script>

<template>
  <section :id="id" ref="root" class="relative scroll-mt-20 px-5 py-[14vh] md:px-[8.7%]" :class="dark ? 'bg-ink text-white' : 'bg-paper'">
    <div class="grid gap-8 md:grid-cols-[33%_1fr] md:px-[2vw]">
      <div class="pb-head">
        <p v-if="eyebrow" class="eyebrow-hand" :class="dark ? 'text-brand-300' : 'text-deep'">{{ eyebrow }}</p>
        <h2 class="mt-2 max-w-[14ch] text-[clamp(2rem,3.3vw,4.4rem)] font-medium leading-[1]">{{ heading }}</h2>
      </div>
      <div class="grid max-w-[58ch] gap-5 text-[clamp(1.05rem,1.3vw,1.6rem)] font-medium leading-snug" :class="dark ? 'text-white/80' : 'text-ink/80'">
        <p v-for="p in body" :key="p" class="pb-p">{{ p }}</p>
        <slot />
      </div>
    </div>
  </section>
</template>
