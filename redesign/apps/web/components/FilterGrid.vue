<script setup lang="ts" generic="T">
import { gsap } from 'gsap'
import { Flip } from 'gsap/Flip'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

/**
 * Search box + filter chips over a card grid. Cards reflow with Flip when the filter changes
 * and rise in as they scroll into view.
 */
const props = defineProps<{
  items: readonly T[]
  filters: readonly { label: string; value: string }[]
  placeholder: string
  noun: { singular: string; plural: string }
  empty: string
  match: (item: T, filter: string, q: string) => boolean
  itemKey: (item: T) => string
  cols?: string
}>()

const q = ref('')
const filter = ref('all')
const shown = computed(() => props.items.filter(i => props.match(i, filter.value, q.value.trim().toLowerCase())))
const grid = ref<HTMLElement | null>(null)
const root = ref<HTMLElement | null>(null)

// capture layout before Vue patches, then animate from it
let state: Flip.FlipState | null = null
watch([filter, q], () => {
  if (!grid.value || prefersReducedMotion()) return
  state = Flip.getState(grid.value.querySelectorAll('.fg-card'))
}, { flush: 'pre' })
watch(shown, async () => {
  await nextTick()
  if (!state || !grid.value) return
  Flip.from(state, {
    targets: grid.value.querySelectorAll('.fg-card'),
    duration: 0.6, ease: 'expo.inOut', absolute: true, scale: true, stagger: 0.015,
    onEnter: els => gsap.fromTo(els, { opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'power3.out' }),
    onLeave: els => gsap.to(els, { opacity: 0, scale: 0.85, duration: 0.3 }),
    onComplete: () => ScrollTrigger.refresh(),
  })
  state = null
})

useMotion(root, () => {
  gsap.from('.fg-bar > *', { y: 20, opacity: 0, duration: 0.7, stagger: 0.05, ease: 'power3.out', scrollTrigger: { trigger: root.value, start: 'top 85%' } })
  if (prefersReducedMotion()) return
  ScrollTrigger.batch(grid.value!.querySelectorAll('.fg-card'), {
    start: 'top 92%', once: true,
    onEnter: els => gsap.fromTo(els, { y: 70, rotateX: 28, opacity: 0, transformOrigin: '50% 100%' }, { y: 0, rotateX: 0, opacity: 1, duration: 0.9, ease: 'expo.out', stagger: 0.06, overwrite: true }),
  })
})
</script>

<template>
  <div ref="root">
    <div class="fg-bar sticky top-[76px] z-20 -mx-2 flex flex-wrap items-center gap-2 rounded-[28px] bg-paper/85 px-2 py-2 backdrop-blur-md">
      <label class="relative min-w-[16rem] flex-1 md:max-w-[26rem]">
        <span class="sr-only">Search</span>
        <svg class="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/50" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><circle cx="6" cy="6" r="4.5" stroke="currentColor" stroke-width="1.5" /><path d="m9.5 9.5 3 3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
        <input v-model="q" type="search" :placeholder="placeholder"
          class="h-11 w-full rounded-full border border-ink/15 bg-white pl-10 pr-4 text-sm outline-none transition focus:border-ink/50">
      </label>
      <button v-for="f in filters" :key="f.value" type="button"
        class="h-11 rounded-full border px-4 text-sm font-medium transition"
        :class="filter === f.value ? 'border-ink bg-ink text-white' : 'border-ink/15 bg-white hover:border-ink/50'"
        :aria-pressed="filter === f.value" @click="filter = f.value">{{ f.label }}</button>
      <span class="ml-auto font-hand text-[1.4rem] text-deep" aria-live="polite">{{ shown.length }} {{ shown.length === 1 ? noun.singular : noun.plural }}</span>
    </div>

    <div ref="grid" class="mt-6 grid gap-[clamp(8px,0.7vw,14px)] [perspective:1400px]" :class="cols ?? 'sm:grid-cols-2 lg:grid-cols-3'">
      <div v-for="(item, i) in shown" :key="itemKey(item)" class="fg-card" :data-flip-id="itemKey(item)">
        <slot :item="item" :index="i" />
      </div>
    </div>
    <p v-if="!shown.length" class="py-20 text-center font-hand text-2xl text-ink/60">{{ empty }}</p>
  </div>
</template>
