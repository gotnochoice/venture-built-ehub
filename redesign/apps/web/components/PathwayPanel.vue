<script setup lang="ts">
import { gsap } from 'gsap'

type Item = { title: string; body: string; number?: string }
const props = defineProps<{
  id: string
  eyebrow: string
  heading: string
  intro: string
  facts: readonly { label: string; value: string }[]
  tabs: readonly { id: string; label: string }[]
  panels: Record<string, readonly Item[]>
  cta: { label: string; href: string }
  color: string
  num: string
}>()

const active = ref(props.tabs[0]!.id)
const root = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)
let busy = false

const pick = async (id: string) => {
  if (id === active.value || busy) return
  busy = true
  const items = list.value!.querySelectorAll('.pw-item')
  await gsap.to(items, { y: -20, opacity: 0, duration: 0.25, stagger: 0.03, ease: 'power2.in' })
  active.value = id
  await nextTick()
  await gsap.fromTo(list.value!.querySelectorAll('.pw-item'), { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.06, ease: 'expo.out' })
  busy = false
}

useMotion(root, () => {
  if (prefersReducedMotion()) return
  // the coloured panel opens from a sliver, its numeral rises through it
  gsap.fromTo('.pw-color', { clipPath: 'inset(40% 30% 40% 30% round 24px)' }, {
    clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none',
    scrollTrigger: { trigger: root.value, start: 'top 90%', end: 'top 30%', scrub: true },
  })
  gsap.fromTo('.pw-num', { yPercent: 60 }, { yPercent: -15, ease: 'none', scrollTrigger: { trigger: root.value, start: 'top bottom', end: 'bottom top', scrub: true } })
  gsap.from('.pw-fact', { y: 20, opacity: 0, duration: 0.7, stagger: 0.07, ease: 'power3.out', scrollTrigger: { trigger: '.pw-facts', start: 'top 85%' } })
  gsap.from('.pw-head > *', { y: 30, opacity: 0, duration: 0.8, stagger: 0.08, ease: 'power3.out', scrollTrigger: { trigger: root.value, start: 'top 70%' } })
  gsap.from('.pw-item', { y: 40, opacity: 0, duration: 0.8, stagger: 0.08, ease: 'expo.out', scrollTrigger: { trigger: list.value, start: 'top 85%' } })
})
</script>

<template>
  <section :id="id" ref="root" class="relative scroll-mt-20 border-t border-ink/10 bg-paper">
    <div class="grid md:min-h-[100svh] md:grid-cols-[42%_1fr]">
      <!-- colour side -->
      <div class="relative">
        <div class="md:sticky md:top-0 md:h-[100svh]">
          <div class="pw-color relative flex h-[60vh] flex-col justify-between overflow-hidden p-6 md:h-full md:p-[2.2vw]" :class="color">
            <span class="pw-num pointer-events-none absolute -bottom-[8%] -left-[4%] text-[clamp(14rem,30vw,40rem)] font-semibold leading-[0.8] tracking-[-0.08em] text-white">{{ num }}</span>
            <p class="relative label-mono">{{ eyebrow }}</p>
            <dl class="pw-facts relative ml-auto grid w-full max-w-[22rem] gap-1.5">
              <div v-for="f in facts" :key="f.label" class="pw-fact flex items-baseline justify-between gap-4 rounded-full bg-white/90 px-4 py-2.5 backdrop-blur-sm">
                <dt class="label-mono text-ink/55">{{ f.label }}</dt>
                <dd class="text-right text-sm font-medium">{{ f.value }}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      <!-- content side -->
      <div class="flex flex-col px-5 py-[10vh] md:px-[4vw] md:py-[16vh]">
        <div class="pw-head">
          <h2 class="text-[clamp(2.6rem,5vw,6.4rem)] font-medium leading-[0.95]">{{ heading }}</h2>
          <p class="mt-5 max-w-[46ch] text-[clamp(1rem,1.15vw,1.4rem)] font-medium leading-snug text-ink/75">{{ intro }}</p>
        </div>

        <div class="mt-10 flex flex-wrap gap-1.5" role="tablist">
          <button v-for="t in tabs" :key="t.id" role="tab" type="button" :aria-selected="active === t.id"
            class="h-10 rounded-full border px-4 text-sm font-medium transition"
            :class="active === t.id ? 'border-ink bg-ink text-white' : 'border-ink/20 hover:border-ink/60'"
            @click="pick(t.id)">{{ t.label }}</button>
        </div>

        <ol ref="list" class="mt-5 grid gap-2 sm:grid-cols-2">
          <li v-for="(it, i) in panels[active]" :key="`${active}-${it.title}`"
            class="pw-item relative flex min-h-[11rem] flex-col rounded-[clamp(12px,1vw,18px)] bg-white p-[clamp(14px,1.2vw,22px)]"
            :class="panels[active]!.length % 2 && i === panels[active]!.length - 1 ? 'sm:col-span-2' : ''">
            <span class="font-hand text-[clamp(1.3rem,1.5vw,1.9rem)] leading-none text-deep">{{ it.number ? `Step ${it.number}` : String(i + 1).padStart(2, '0') }}</span>
            <h3 class="mt-auto pt-6 text-[clamp(1.1rem,1.3vw,1.6rem)] font-semibold leading-tight tracking-tight">{{ it.title }}</h3>
            <p class="mt-2 text-[clamp(0.85rem,0.9vw,1.05rem)] leading-relaxed text-ink/70">{{ it.body }}</p>
          </li>
        </ol>

        <CtaLink :to="cta.href" variant="ink" class="mt-8 self-start">{{ cta.label }}</CtaLink>
      </div>
    </div>
  </section>
</template>
