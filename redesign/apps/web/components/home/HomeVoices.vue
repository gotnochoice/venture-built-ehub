<script setup lang="ts">
import { gsap } from 'gsap'

/**
 * PLACEHOLDER CONTENT — replace with real, approved quotes, names, roles and photos
 * from Venture Built members and mentors before launch.
 */
const voices = [
  { q: 'Replace with a real member quote', b: 'A short story from a Cohort member about what changed for them.', n: 'Member name', r: 'Cohort · Dept.' },
  { q: 'Replace with a real mentor quote', b: 'Why this mentor gives their time to student builders.', n: 'Mentor name', r: 'Founder · Company' },
  { q: 'Replace with a Club member quote', b: 'What a monthly build session felt like from the inside.', n: 'Member name', r: 'Club · Level' },
  { q: 'Replace with a partner quote', b: 'What a partner organisation got from Demo Day.', n: 'Partner name', r: 'Role · Organisation' },
]
const i = ref(1)
const at = (d: number) => voices[(i.value + d + voices.length) % voices.length]
const root = ref<HTMLElement | null>(null)
let busy = false

const go = (d: number) => {
  if (busy) return
  busy = true
  const slots = root.value!.querySelectorAll('.v-slot')
  gsap.timeline({ onComplete: () => { busy = false } })
    .to(slots, { x: -d * 40, opacity: 0, duration: 0.3, ease: 'power2.in', stagger: 0.04 })
    .add(() => { i.value = (i.value + d + voices.length) % voices.length })
    .fromTo(slots, { x: d * 40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.6, ease: 'expo.out', stagger: 0.05 })
}

useMotion(root, () => {
  gsap.from('.v-title', { yPercent: 60, opacity: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: root.value, start: 'top 75%' } })
  gsap.from('.v-dot', { scale: 0, duration: 0.4, stagger: 0.03, scrollTrigger: { trigger: '.v-frame', start: 'top 75%' } })
  gsap.from('.v-slot', { y: 40, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.1, scrollTrigger: { trigger: '.v-frame', start: 'top 75%' } })
})
</script>

<template>
  <section ref="root" class="relative bg-paper py-[14vh]">
    <h2 class="v-title gutter text-center text-[clamp(2rem,3.3vw,4.4rem)] font-medium">Heard from the early builders.</h2>
    <p class="mt-2 text-center label-mono text-coral">Placeholder quotes · replace before launch</p>

    <div class="v-frame relative mt-[7vh] border-y border-ink/10">
      <div class="v-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <!-- column guides with dots at each crossing -->
      <div class="relative grid md:grid-cols-[26%_11.5%_25%_11.5%_26%]">
        <div v-for="(d, k) in [-1, 0, 1]" :key="d" class="v-col relative px-[1.2vw] py-[1.2vw]"
          :class="[k === 0 && 'hidden md:block md:col-start-1', k === 1 && 'md:col-start-3', k === 2 && 'hidden md:block md:col-start-5']">
          <article class="v-slot flex h-full min-h-[16vw] flex-col rounded-[clamp(10px,0.9vw,16px)] p-[clamp(12px,0.9vw,16px)]"
            :class="d === 0 ? 'bg-white shadow-[0_1px_2px_rgba(10,31,20,0.06)]' : 'border border-ink/15'">
            <div class="flex gap-3">
              <span class="block aspect-square w-[32%] shrink-0 rounded-lg" :class="d === 0 ? 'bg-sage' : 'border border-ink/15'" />
              <div v-if="d === 0">
                <p class="text-[clamp(0.95rem,1vw,1.25rem)] font-semibold leading-tight">{{ at(d).q }}</p>
                <p class="mt-2 text-[clamp(0.75rem,0.78vw,0.95rem)] leading-snug text-ink/75">{{ at(d).b }}</p>
              </div>
            </div>
            <div class="mt-auto flex items-end justify-between border-t border-ink/15 pt-2">
              <span class="font-hand text-[clamp(1rem,1.1vw,1.4rem)]">{{ at(d).n }}</span>
              <span class="label-mono text-[0.55rem] text-ink/55">{{ at(d).r }}</span>
            </div>
          </article>
        </div>
        <span v-for="x in ['26%', '37.5%', '62.5%', '74%']" :key="x" class="absolute inset-y-0 hidden w-px bg-ink/10 md:block" :style="{ left: x }" />
        <template v-for="x in ['26%', '37.5%', '62.5%', '74%']" :key="`d${x}`">
          <span class="v-dot absolute -top-[3px] hidden size-[6px] -translate-x-1/2 bg-ink md:block" :style="{ left: x }" />
          <span class="v-dot absolute -bottom-[3px] hidden size-[6px] -translate-x-1/2 bg-ink md:block" :style="{ left: x }" />
        </template>
      </div>
    </div>

    <div class="mt-5 flex items-center justify-center gap-2">
      <button class="grid size-9 place-items-center rounded-full border border-ink/30 transition hover:bg-ink hover:text-white" aria-label="Previous" @click="go(-1)">←</button>
      <span class="w-14 text-center font-mono text-[11px] tabular-nums text-ink/60">{{ String(i + 1).padStart(2, '0') }} / {{ String(voices.length).padStart(2, '0') }}</span>
      <button class="grid size-9 place-items-center rounded-full border border-ink/30 transition hover:bg-ink hover:text-white" aria-label="Next" @click="go(1)">→</button>
    </div>
  </section>
</template>

<style scoped>
.v-grid {
  background-image:
    linear-gradient(to right, rgb(10 31 20 / 0.05) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(10 31 20 / 0.05) 1px, transparent 1px);
  background-size: 24px 24px;
}
</style>
