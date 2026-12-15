<script setup lang="ts">
import { gsap } from 'gsap'

defineProps<{ eyebrow?: string; heading: string; intro?: string; center?: boolean }>()
const root = ref<HTMLElement | null>(null)
useMotion(root, () => {
  if (prefersReducedMotion()) return
  gsap.from(root.value!.children, { y: 30, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.08, scrollTrigger: { trigger: root.value, start: 'top 80%' } })
})
</script>

<template>
  <div ref="root" :class="center && 'text-center'">
    <p v-if="eyebrow" class="eyebrow-hand text-deep">{{ eyebrow }}</p>
    <h2 class="mt-2 max-w-[18ch] text-[clamp(2rem,3.3vw,4.4rem)] font-medium leading-[1]" :class="center && 'mx-auto'">{{ heading }}</h2>
    <p v-if="intro" class="mt-4 max-w-[52ch] text-[clamp(1rem,1.15vw,1.4rem)] font-medium leading-snug text-ink/70" :class="center && 'mx-auto'">{{ intro }}</p>
  </div>
</template>
