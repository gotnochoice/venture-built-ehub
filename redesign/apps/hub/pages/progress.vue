<script setup lang="ts">
import { weeks } from '~/data/curriculum'
const { s } = useHub()
const root = ref<HTMLElement>(); useReveal(root)
const pct = computed(() => Math.round(s.value.submitted.length / 12 * 100))
const ring = ref<SVGCircleElement>()
onMounted(async () => {
  const { gsap } = await import('gsap')
  gsap.fromTo(ring.value!, { strokeDashoffset: 302 }, { strokeDashoffset: 302 - 302 * pct.value / 100, duration: 1.6, ease: 'expo.out', delay: .2 })
})
const status = (n: number) => s.value.submitted.includes(n) ? 'Approved' : n === currentWeek ? 'In progress' : n < currentWeek ? 'Missing' : 'Locked'
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Progress" title="Your twelve weeks" lede="Each week unlocks when the one before it is handed in. Mentors approve hand-ins before the next session." />
    <div class="grid gap-4 lg:grid-cols-[320px_1fr]">
      <section data-r class="card flex flex-col items-center p-8 text-center lg:sticky lg:top-8 lg:self-start">
        <svg viewBox="0 0 110 110" class="size-48 -rotate-90"><circle cx="55" cy="55" r="48" fill="none" stroke="var(--color-paper)" stroke-width="9" /><circle ref="ring" cx="55" cy="55" r="48" fill="none" stroke="var(--color-brand)" stroke-width="9" stroke-linecap="round" stroke-dasharray="302" stroke-dashoffset="302" /></svg>
        <p class="-mt-[7.4rem] mb-[4.4rem] text-4xl font-semibold">{{ pct }}%</p>
        <p class="font-medium">{{ s.submitted.length }} of 12 approved</p>
        <p class="mt-1 text-sm text-ink/55">Keep a streak going: hand in before each session.</p>
      </section>
      <ol class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <li v-for="w in weeks" :key="w.n" data-r class="card relative overflow-hidden p-5" :class="status(w.n) === 'Locked' && 'opacity-55'">
          <div class="flex items-center justify-between">
            <span class="text-4xl font-semibold tracking-tight" :class="status(w.n) === 'Approved' ? 'text-brand' : 'text-ink/15'">{{ String(w.n).padStart(2, '0') }}</span>
            <span class="chip" :class="{ 'bg-mint': status(w.n) === 'Approved', 'bg-ink text-white': status(w.n) === 'In progress', 'bg-coral/40': status(w.n) === 'Missing' }">
              <HubIcon v-if="status(w.n) === 'Locked'" name="lock" :size="12" />{{ status(w.n) }}
            </span>
          </div>
          <p class="mt-3 text-sm font-medium leading-snug">{{ w.title }}</p>
          <p class="mt-1 text-xs text-ink/45">{{ w.assignment.title }} · due {{ w.assignment.due }}</p>
          <NuxtLink v-if="status(w.n) !== 'Locked'" :to="`/curriculum?week=${w.n}&tab=assignment`" class="absolute inset-0" :aria-label="`Open week ${w.n}`" />
        </li>
      </ol>
    </div>
  </div>
</template>
