<script setup lang="ts">
import { gsap } from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { sectionFor, type Tone } from '~/data/nav'
import { me } from '~/data/people'

/** Page hero in the marketing site's language: coloured panel per section, guide lines with corner dots,
 *  mono labels, masked line reveal and a giant outlined index number that drifts with the cursor. */
const props = defineProps<{ eyebrow?: string; title: string; lede?: string; tone?: Tone }>()
const route = useRoute()
const sec = computed(() => sectionFor(route.path))
const tone = computed(() => props.tone ?? sec.value.tone)
const dark = computed(() => tone.value === 'ink')
const bg: Record<Tone, string> = { ink: 'bg-ink text-white', brand: 'bg-brand text-ink', sand: 'bg-sand text-ink', sky: 'bg-sky text-ink', coral: 'bg-coral text-ink' }
const num = computed(() => String(sec.value.index).padStart(2, '0'))
const labels = computed(() => ['Venture Built Hub', sec.value.group ? `${sec.value.group.label} / ${sec.value.item?.label}` : 'Dashboard', `Week ${String(currentWeek).padStart(2, '0')} / 12`, me.cohort])

const root = ref<HTMLElement>(); const ghost = ref<HTMLElement>()
let split: SplitText | undefined
function move(e: PointerEvent) {
  if (!ghost.value || !root.value) return
  const r = root.value.getBoundingClientRect()
  gsap.to(ghost.value, { x: ((e.clientX - r.left) / r.width - .5) * 40, y: ((e.clientY - r.top) / r.height - .5) * 24, duration: 1.2, ease: 'power3.out' })
}
onMounted(() => {
  const el = root.value!; const q = gsap.utils.selector(el)
  split = SplitText.create(q('.hh-title')[0], { type: 'lines', mask: 'lines' })
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  gsap.timeline({ delay: .05 })
    .from(el, { clipPath: 'inset(6% 3% 6% 3% round 40px)', duration: 1.1, ease: 'expo.out' })
    .from(q('.hh-h'), { scaleX: 0, duration: 1.1, ease: 'expo.inOut' }, 0)
    .from(q('.hh-v'), { scaleY: 0, duration: 1.1, ease: 'expo.inOut', stagger: .06 }, 0)
    .from(q('.hh-dot'), { scale: 0, duration: .4, ease: 'back.out(3)', stagger: .05 }, .5)
    .from(q('.hh-label'), { y: 12, opacity: 0, duration: .6, ease: 'power3.out', stagger: .05 }, .25)
    .from(q('.hh-eyebrow'), { y: 16, opacity: 0, duration: .6, ease: 'power3.out' }, .3)
    .from(split.lines, { yPercent: 110, duration: 1, ease: 'expo.out', stagger: .08 }, .35)
    .from(q('.hh-sub, .hh-actions > *'), { y: 16, opacity: 0, duration: .7, ease: 'power3.out', stagger: .06 }, .55)
    .from(ghost.value ?? [], { yPercent: 40, opacity: 0, duration: 1.4, ease: 'expo.out' }, .2)
})
onBeforeUnmount(() => split?.revert())
</script>

<template>
  <header ref="root" class="relative mb-5 overflow-hidden rounded-[28px]" :class="bg[tone]" @pointermove="move">
    <div class="pointer-events-none absolute inset-0" :class="dark ? 'bg-grid-dark' : 'bg-grid'" />
    <!-- guides -->
    <span class="hh-h pointer-events-none absolute inset-x-0 top-12 h-px origin-left" :class="dark ? 'bg-white/15' : 'bg-ink/15'" />
    <span v-for="x in ['left-[5%]', 'right-[5%]']" :key="x" class="hh-v pointer-events-none absolute inset-y-0 hidden w-px origin-top md:block" :class="[x, dark ? 'bg-white/15' : 'bg-ink/15']" />
    <span v-for="x in ['left-[5%] -translate-x-1/2', 'right-[5%] translate-x-1/2']" :key="x" class="hh-dot pointer-events-none absolute top-12 hidden size-[7px] -translate-y-1/2 rounded-[1px] md:block" :class="[x, dark ? 'bg-brand' : 'bg-ink']" />

    <!-- mono labels -->
    <div class="relative flex h-12 items-center justify-between gap-4 px-6 md:px-[5%] md:pl-[calc(5%+1.25rem)] md:pr-[calc(5%+1.25rem)]">
      <span v-for="(l, i) in labels" :key="l" class="hh-label label-mono truncate opacity-60" :class="i > 1 && 'hidden md:block'">{{ l }}</span>
    </div>

    <!-- giant index -->
    <div v-if="!$slots.aside && sec.index" ref="ghost" class="pointer-events-none absolute -bottom-[0.18em] right-[3%] select-none text-[clamp(9rem,19vw,19rem)] font-medium leading-none tracking-[-0.06em] text-transparent"
      :style="{ WebkitTextStroke: dark ? '1.5px rgb(255 255 255 / .22)' : '1.5px rgb(10 31 20 / .22)' }" aria-hidden="true">{{ num }}</div>

    <div class="relative grid gap-8 px-6 pb-8 pt-10 md:px-[calc(5%+1.25rem)] md:pb-12 md:pt-14" :class="$slots.aside && 'lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end'">
      <div class="max-w-[52rem]">
        <p v-if="eyebrow" class="hh-eyebrow eyebrow-hand !text-[1.8rem]" :class="dark ? 'text-brand-300' : 'text-ink/80'">{{ eyebrow }}</p>
        <h1 class="hh-title mt-2 max-w-[16ch] text-[clamp(2.4rem,5vw,5.2rem)] font-medium leading-[0.95] tracking-[-0.045em]">{{ title }}</h1>
        <div class="mt-6 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <p v-if="lede" class="hh-sub max-w-[40ch] text-[clamp(.98rem,1.1vw,1.15rem)] font-medium leading-snug" :class="dark ? 'text-white/70' : 'text-ink/70'">{{ lede }}</p>
          <div v-if="$slots.default" class="hh-actions flex flex-wrap items-center gap-2"><slot /></div>
        </div>
      </div>
      <div v-if="$slots.aside" class="hh-actions relative"><slot name="aside" /></div>
    </div>
  </header>
</template>
