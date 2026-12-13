<script setup lang="ts">
import { gsap } from 'gsap'

const faqs = [
  { q: 'Who can join, and do I need an idea or a startup?', a: 'Undergraduate and postgraduate students who want to build. You do not need a startup, a finished product or a co-founder.' },
  { q: 'Do I have to be at OAU?', a: 'No. The Community is open to students anywhere, including webinars and virtual founder sessions. The Club and Cohort currently run at OAU.' },
  { q: "What's the difference between the Community, Club and Cohort?", a: 'Community is open and online, for learning and connecting. Club is a year-round campus group for exploring and collaborating. Cohort is our selective 12-week in-person programme for building and testing, ending in Demo Day.' },
  { q: 'Is it free?', a: 'Yes. No programme fees and no equity. Venture Built does not invest in member startups, but helps promising teams prepare and connect with programmes and investors.' },
  { q: "Can I take part if I don't want to be a founder?", a: 'Yes. Co-builders, researchers and curious students are welcome. The Co-Builders space in the Hub is made for this.' },
  { q: "What if I don't get into the Cohort?", a: 'The Community stays open, and you can apply again when applications reopen.' },
  { q: 'How can founders, investors and organisations get involved?', a: 'Mentor or judge through Partners & Mentors, join the investor network, or partner with us on programmes and events.' },
]
const open = ref<number | null>(0)
const toggle = async (i: number) => {
  const prev = open.value
  open.value = prev === i ? null : i
  await nextTick()
  const el = document.querySelector<HTMLElement>(`#faq-a-${i}`)
  if (el && open.value === i) gsap.from(el, { height: 0, opacity: 0, duration: 0.45, ease: 'power3.out' })
}
</script>

<template>
  <section id="faq" class="bg-grid py-24 md:py-32">
    <div class="container-x grid gap-10 md:grid-cols-12">
      <div class="md:col-span-4">
        <p class="eyebrow-hand text-deep">FAQ</p>
        <h2 class="mt-2 text-4xl md:text-5xl">Good questions, straight answers.</h2>
      </div>
      <ul class="divide-y divide-ink/15 border-y border-ink/15 md:col-span-7 md:col-start-6">
        <li v-for="(f, i) in faqs" :key="f.q">
          <button class="flex w-full items-center justify-between gap-6 py-5 text-left text-lg font-medium md:text-xl"
            :aria-expanded="open === i" :aria-controls="`faq-a-${i}`" @click="toggle(i)">
            {{ f.q }}
            <span class="grid size-8 shrink-0 place-items-center text-2xl font-light transition-transform duration-300" :class="open === i ? 'rotate-45' : ''">+</span>
          </button>
          <div v-show="open === i" :id="`faq-a-${i}`" class="overflow-hidden">
            <p class="max-w-xl pb-6 text-ink/70">{{ f.a }}</p>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>
