<script setup lang="ts">
import { gsap } from 'gsap'

const tabs = ['Community', 'Club', 'Cohort'] as const
type Tab = typeof tabs[number]
const active = ref<Tab>('Community')
const detail: Record<Tab, { who: string; entry: string; items: string[]; cta: { l: string; to: string } }> = {
  Community: { who: 'Students anywhere', entry: 'No application', items: ['WhatsApp network', 'Free Hub learning', 'Co-founder matching', 'Webinars and virtual founder sessions'], cta: { l: 'Join the Community', to: '/community' } },
  Club: { who: 'Any OAU student', entry: 'Short application, reviewed in a week', items: ['Monthly on-campus builds', 'Full Hub access', 'Real problems and challenges', 'Priority path to the Cohort'], cta: { l: 'Apply to the Club', to: '/apply' } },
  Cohort: { who: 'Selected OAU builders', entry: 'Application, then two interviews', items: ['12 weeks, in person', 'Weekly masterclasses', 'Mentors, operators, investors', 'Demo Day and the Grand Pitch'], cta: { l: 'Apply for the Cohort', to: '/apply' } },
}
const list = ref<HTMLElement | null>(null)
const root = ref<HTMLElement | null>(null)
const sweep = (e: MouseEvent) => {
  if (prefersReducedMotion()) return
  const el = (e.currentTarget as HTMLElement).querySelector('.sweep')
  gsap.fromTo(el, { xPercent: 0 }, { xPercent: 165, duration: 0.9, ease: 'power2.inOut' })
}
useMotion(root, () => {
  gsap.from('.price-card', { y: 50, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '.price-card', start: 'top 80%' } })
})
watch(active, async () => {
  await nextTick()
  gsap.from(list.value!.children, { x: 16, opacity: 0, stagger: 0.05, duration: 0.45, ease: 'power3.out' })
})
</script>

<template>
  <section ref="root" class="relative bg-paper py-[14vh]">
    <div class="gutter">
      <p class="text-center eyebrow-hand text-deep">The price</p>
      <h2 class="mt-3 text-center text-[clamp(2rem,3.3vw,4.4rem)] font-medium leading-[1.02]">One price.<br>Every pathway.</h2>
      <div class="mt-6 flex justify-center">
        <div class="flex rounded-full border border-ink/12 bg-white p-1" role="tablist">
          <button v-for="t in tabs" :key="t" role="tab" :aria-selected="active === t"
            class="rounded-full px-4 py-1.5 text-[13px] font-medium transition" :class="active === t ? 'bg-ink text-white' : 'text-ink/70 hover:text-ink'"
            @click="active = t">{{ t }}</button>
        </div>
      </div>

      <div class="price-card mx-auto mt-6 w-full md:w-[42vw] md:min-w-[620px]">
        <div class="grid overflow-hidden rounded-t-[clamp(10px,0.8vw,14px)] md:grid-cols-2">
          <div class="flex min-h-[clamp(14rem,15vw,20rem)] flex-col justify-between bg-brand p-[clamp(14px,1.1vw,20px)]">
            <p class="text-[13px] font-semibold">{{ active }}</p>
            <p class="flex items-end gap-2"><span class="price text-[clamp(4.5rem,6.2vw,8rem)] font-medium leading-[0.85] tracking-tighter">₦0</span><span class="pb-2 text-[13px] font-semibold">/ forever</span></p>
          </div>
          <div class="bg-white p-[clamp(14px,1.1vw,20px)]">
            <p class="label-mono text-ink/50">{{ detail[active].who }} · {{ detail[active].entry }}</p>
            <ul ref="list" class="mt-4 divide-y divide-ink/10 text-[clamp(0.75rem,0.78vw,0.95rem)]">
              <li v-for="it in detail[active].items" :key="it" class="flex items-center gap-3 py-2"><span class="size-1.5 bg-ink" />{{ it }}</li>
              <li class="flex items-center gap-3 py-2"><span class="size-1.5 bg-ink" />No fees, no equity taken</li>
            </ul>
          </div>
        </div>
        <NuxtLink :to="detail[active].cta.to" class="sweep-bar group relative mt-1.5 flex items-center justify-between overflow-hidden rounded-[8px] bg-ink px-4 py-3 text-[13px] font-medium text-white"
          @mouseenter="sweep">
          <span class="sweep pointer-events-none absolute inset-y-0 right-full flex w-[160%]" aria-hidden="true">
            <i class="w-1/5 -skew-x-[35deg] bg-lime" /><i class="w-1/5 -skew-x-[35deg] bg-sand" /><i class="w-1/5 -skew-x-[35deg] bg-sky" /><i class="w-1/5 -skew-x-[35deg] bg-sage" />
          </span>
          <span class="relative">{{ detail[active].cta.l }}</span>
          <span class="relative transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5">↗</span>
        </NuxtLink>
      </div>
      <p class="mx-auto mt-6 max-w-lg text-center text-[13px] text-ink/60">Venture Built doesn't invest in member startups. We help promising teams prepare and connect with programmes and investors.</p>
    </div>
  </section>
</template>
