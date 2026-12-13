<script setup lang="ts">
import { gsap } from 'gsap'
import { SplitText } from 'gsap/SplitText'

/** Inner-page hero: hand eyebrow, big title, guide grid with corner dots and labels, like the home hero. */
const props = defineProps<{ eyebrow?: string; title: string; sub?: string; labels?: [string, string, string, string]; tone?: 'paper' | 'brand' | 'ink' }>()
const root = ref<HTMLElement | null>(null)
const dark = computed(() => props.tone === 'ink')

useMotion(root, () => {
  const reduced = prefersReducedMotion()
  const split = SplitText.create(root.value!.querySelector('.ph-title')!, { type: 'lines', mask: 'lines' })
  const tl = gsap.timeline({ delay: 0.15 })
  if (reduced) return
  tl.from('.ph-line', { scaleX: 0, duration: 1.1, ease: 'expo.inOut', stagger: 0.08 })
    .from('.ph-vline', { scaleY: 0, duration: 1.1, ease: 'expo.inOut', stagger: 0.08 }, 0)
    .from('.ph-dot', { scale: 0, duration: 0.4, ease: 'back.out(3)', stagger: 0.05 }, 0.6)
    .from('.ph-eyebrow', { y: 20, opacity: 0, duration: 0.7, ease: 'power3.out' }, 0.3)
    .from(split.lines, { yPercent: 110, duration: 1, ease: 'expo.out', stagger: 0.08 }, 0.35)
    .from('.ph-sub, .ph-actions > *, .ph-label', { y: 20, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.06 }, 0.6)
    .from('.ph-slot', { y: 40, opacity: 0, duration: 1, ease: 'power3.out' }, 0.8)
})
</script>

<template>
  <section ref="root" class="relative overflow-hidden pb-[8vh] pt-[18vh]"
    :class="[tone === 'brand' && 'bg-brand', tone === 'ink' && 'bg-ink text-white', (!tone || tone === 'paper') && 'bg-paper']">
    <!-- guides -->
    <span class="ph-vline pointer-events-none absolute inset-y-0 left-[8.7%] hidden w-px origin-top md:block" :class="dark ? 'bg-white/10' : 'bg-ink/10'" />
    <span class="ph-vline pointer-events-none absolute inset-y-0 right-[8.7%] hidden w-px origin-top md:block" :class="dark ? 'bg-white/10' : 'bg-ink/10'" />
    <span class="ph-line pointer-events-none absolute inset-x-0 top-[14vh] h-px origin-left" :class="dark ? 'bg-white/10' : 'bg-ink/10'" />

    <span v-for="x in ['left-[8.7%]', 'right-[8.7%]']" :key="x" class="ph-dot pointer-events-none absolute top-[14vh] hidden size-[6px] -translate-y-1/2 md:block" :class="[x, x.startsWith('left') ? '-translate-x-1/2' : 'translate-x-1/2', dark ? 'bg-white' : 'bg-ink']" />
    <div class="relative px-5 md:px-[8.7%]">
      <div class="relative md:px-[2vw]">
        <p v-if="eyebrow" class="ph-eyebrow eyebrow-hand" :class="dark ? 'text-brand-300' : tone === 'brand' ? 'text-ink' : 'text-deep'">{{ eyebrow }}</p>
        <h1 class="ph-title mt-3 max-w-[18ch] text-[clamp(2.6rem,5.2vw,7rem)] font-medium leading-[0.95]">{{ title }}</h1>
        <div class="mt-6 grid items-end gap-6 md:grid-cols-[1fr_auto]">
          <p v-if="sub" class="ph-sub max-w-[46ch] text-[clamp(1rem,1.15vw,1.4rem)] font-medium leading-snug" :class="dark ? 'text-white/75' : 'text-ink/75'">{{ sub }}</p>
          <div class="ph-actions flex flex-wrap gap-2"><slot name="actions" /></div>
        </div>
        <div v-if="labels" class="mt-8 hidden justify-between md:flex">
          <span v-for="l in labels" :key="l" class="ph-label label-mono" :class="dark ? 'text-white/50' : 'text-ink/50'">{{ l }}</span>
        </div>
      </div>
      <div v-if="$slots.default" class="ph-slot mt-[6vh] md:px-[2vw]"><slot /></div>
    </div>
  </section>
</template>
