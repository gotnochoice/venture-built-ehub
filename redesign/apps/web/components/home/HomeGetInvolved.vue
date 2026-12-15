<script setup lang="ts">
import { gsap } from 'gsap'

const roles = [
  { t: 'Founders & operators', d: 'Mentor students, share what you have learned, or bring a real problem to work on.', l: 'Work with students', to: '/partners#mentors', c: 'bg-sage' },
  { t: 'Investors', d: 'Meet emerging student talent and see early products as they take shape.', l: 'Join the investor network', to: '/investor-network', c: 'bg-sky' },
  { t: 'Partners', d: 'Work with us on programmes, events and opportunities that support student innovation.', l: 'Partner with us', to: '/partners', c: 'bg-sand' },
]
const root = ref<HTMLElement | null>(null)
useMotion(root, () => {
  gsap.from('.gi-card', { y: 50, opacity: 0, stagger: 0.1, duration: 0.8, ease: 'power3.out', scrollTrigger: { trigger: '.gi-grid', start: 'top 80%' } })
})
</script>

<template>
  <section ref="root" class="bg-grid py-24 md:py-32">
    <div class="container-x">
      <div class="grid gap-3 md:grid-cols-12">
        <div class="flex flex-col justify-between rounded-3xl bg-white p-7 md:col-span-7 md:p-10">
          <div>
            <p class="eyebrow-hand text-deep">Get involved</p>
            <h2 class="mt-2 text-4xl md:text-6xl">Meet the next builders early.</h2>
          </div>
          <p class="mt-10 max-w-md text-ink/70">Venture Built connects students to the people who build, back and work with new ventures. If that's you, there's a way in.</p>
        </div>
        <div class="relative overflow-hidden rounded-3xl bg-brand p-7 md:col-span-5 md:p-10">
          <span class="rounded-full bg-deep px-3 py-1 text-xs font-medium text-white">Now hiring</span>
          <p class="mt-6 text-[5.5rem] font-semibold leading-none tracking-tighter">2</p>
          <p class="mt-1 text-2xl leading-tight">student leadership roles open</p>
          <p class="font-hand mt-1 text-xl">Head of Growth · Community Builder Head</p>
          <CtaLink to="/join-team" class="mt-8">See open roles</CtaLink>
          <div class="pointer-events-none absolute -bottom-16 -right-16 size-56 rounded-full bg-deep/15" />
        </div>
      </div>
      <div class="gi-grid mt-3 grid gap-3 md:grid-cols-3">
        <NuxtLink v-for="r in roles" :key="r.t" :to="r.to" class="gi-card group flex min-h-60 flex-col justify-between rounded-3xl p-7 transition hover:-translate-y-1" :class="r.c">
          <div>
            <h3 class="text-2xl">{{ r.t }}</h3>
            <p class="mt-2 text-sm text-ink/75">{{ r.d }}</p>
          </div>
          <span class="mt-6 inline-flex items-center gap-2 text-sm font-medium">{{ r.l }} <span class="transition group-hover:translate-x-1">→</span></span>
        </NuxtLink>
      </div>
    </div>
  </section>
</template>
