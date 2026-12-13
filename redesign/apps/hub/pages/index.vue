<script setup lang="ts">
import { weeks } from '~/data/curriculum'
import { events } from '~/data/events'
import { me, members } from '~/data/people'

const { s, toggle } = useHub()
const toast = useToast()
const root = ref<HTMLElement>()
useReveal(root)

const week = weeks[currentWeek - 1]
const prev = weeks[currentWeek - 2]
const upcoming = events.filter(e => !e.past).slice(0, 4)
const masterclass = weeks.find(w => w.n >= currentWeek && w.kind)!
const done = computed(() => s.value.submitted.length)
const cobuilders = members.filter(m => m.building && m.needs).slice(0, 3)
const hour = new Date().getHours()
const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
const ticker = [`Week ${currentWeek}: ${week.title}`, `${week.assignment.title} due ${week.assignment.due}`, `Next masterclass ${masterclass.date}`, '4 teams want designers', 'Build night Dec 20 at Opolo Hub', 'Grand Pitch Feb 19']
const counter = ref<HTMLElement>()
onMounted(async () => {
  const { gsap } = await import('gsap')
  gsap.from(counter.value!, { duration: 1.4, scrambleText: { text: String(currentWeek).padStart(2, '0'), chars: '0123456789', speed: .6 }, delay: .3 })
  gsap.from('.seg', { scaleY: 0, transformOrigin: 'bottom', duration: .8, ease: 'expo.out', stagger: .04, delay: .5 })
})

const blocker = ref('')
const blockers = ref([
  { who: members[6], text: 'Getting people to actually reply to interview requests.', cheers: 4 },
  { who: members[2], text: 'Cold storage quotes are way above what farmers can pay.', cheers: 7 },
])
function post() {
  if (!blocker.value.trim()) return
  blockers.value.unshift({ who: { ...members[0], name: me.name, initials: me.initials, hue: 'bg-brand-300' }, text: blocker.value.trim(), cheers: 0 })
  blocker.value = ''; toast('Posted to this week')
}
function rsvp(id: string) { toast(toggle('rsvp', id) ? 'You’re going' : 'RSVP removed') }
</script>

<template>
  <div ref="root">
    <HubHead :eyebrow="`${hello},`" title="Let’s build something people need." lede="Here’s what matters this week. Everything else can wait.">
      <CtaLink to="/curriculum" variant="brand">Open curriculum</CtaLink>
      <template #aside>
        <div class="text-right">
          <p class="label-mono text-white/50">Week</p>
          <p class="flex items-start justify-end font-medium leading-[.8] tracking-[-0.06em]"><span ref="counter" class="text-[clamp(6rem,11vw,11rem)] text-brand">{{ String(currentWeek).padStart(2, '0') }}</span><span class="mt-2 text-[clamp(2rem,3vw,3rem)] text-white/35">/12</span></p>
          <div class="mt-4 flex h-10 items-end justify-end gap-1">
            <span v-for="w in 12" :key="w" class="seg w-2.5 rounded-sm" :class="w < currentWeek ? 'h-6 bg-brand' : w === currentWeek ? 'h-10 bg-white' : 'h-3 bg-white/15'" />
          </div>
        </div>
      </template>
    </HubHead>

    <!-- ticker -->
    <div class="mb-5 overflow-hidden rounded-full bg-white py-3 shadow-[0_0_0_1px_rgb(10_31_20/.07)]" aria-label="Latest">
      <div class="marquee">
        <span v-for="(t, i) in [...ticker, ...ticker]" :key="i" class="flex items-center gap-6 pr-6 text-sm font-medium"><span class="size-1.5 rounded-full bg-brand" />{{ t }}</span>
      </div>
    </div>

    <div class="grid gap-4 lg:grid-cols-12">
      <!-- Next step -->
      <section data-r class="relative overflow-hidden rounded-[22px] bg-brand p-6 md:p-8 lg:col-span-8">
        <div class="bg-grid pointer-events-none absolute inset-0" />
        <span class="pointer-events-none absolute -right-4 -top-10 select-none text-[13rem] font-medium leading-none tracking-[-0.06em] text-ink/[.07]">{{ String(week.n).padStart(2, '0') }}</span>
        <div class="relative">
        <p class="label-mono text-ink/60">Your next step</p>
        <h2 class="mt-3 max-w-[30rem] text-2xl font-semibold leading-tight tracking-tight md:text-[28px]">{{ week.assignment.title }}</h2>
        <p class="mt-2 max-w-[34rem] text-[15px] text-ink/70">{{ week.assignment.brief }}</p>
        <div class="mt-6 flex flex-wrap items-center gap-3">
          <CtaLink :to="`/curriculum?week=${week.n}&tab=assignment`" variant="ink">Start assignment</CtaLink>
          <span class="chip bg-white/60"><HubIcon name="clock" :size="13" /> Due {{ week.assignment.due }}</span>
          <span v-if="s.submitted.includes(prev.n)" class="chip bg-ink text-white">Week {{ prev.n }} submitted ✓</span>
        </div>
        <div class="mt-8 flex gap-1.5" aria-label="Cohort progress">
          <span v-for="w in weeks" :key="w.n" class="h-1.5 flex-1 rounded-full" :class="w.n < currentWeek ? 'bg-ink' : w.n === currentWeek ? 'bg-white' : 'bg-ink/15'" />
        </div>
        <p class="mt-2 text-xs text-ink/60">{{ done }} of 12 assignments approved</p>
        </div>
      </section>

      <!-- Venture -->
      <section data-r class="relative overflow-hidden rounded-[18px] bg-deep p-6 text-white lg:col-span-4">
        <div class="bg-grid-dark absolute inset-0 opacity-40" />
        <div class="relative">
          <div class="flex items-center justify-between"><span class="label-mono text-white/50">Your venture</span><span class="chip bg-white/10 text-white">{{ me.cohort }}</span></div>
          <p class="mt-6 font-hand text-2xl text-brand-300">{{ me.venture.stage }}</p>
          <h3 class="text-4xl font-semibold tracking-tight">{{ me.venture.name }}</h3>
          <p class="mt-2 text-sm text-white/65">{{ me.venture.pitch }}</p>
          <ol class="mt-6 grid grid-cols-3 gap-2 text-[11px]">
            <li v-for="(st, i) in ['Idea', 'Validate', 'Pitch']" :key="st" class="rounded-lg px-2 py-2" :class="i === 0 ? 'bg-brand text-ink' : 'bg-white/10 text-white/60'">{{ i + 1 }}. {{ st }}</li>
          </ol>
        </div>
      </section>

      <!-- Masterclass tile -->
      <section data-r class="relative flex gap-5 overflow-hidden rounded-[22px] bg-sand p-6 lg:col-span-5">
        <div class="grid h-24 w-20 shrink-0 rotate-[-4deg] place-items-center rounded-2xl bg-white text-center shadow-lg">
          <div><p class="label-mono">{{ masterclass.date.split(' ')[0] }}</p><p class="text-3xl font-semibold leading-none">{{ masterclass.date.split(' ')[1] }}</p></div>
        </div>
        <div class="min-w-0">
          <p class="label-mono text-ink/60">Up next · {{ masterclass.kind }}</p>
          <h3 class="mt-1 font-semibold leading-snug">{{ masterclass.title }}</h3>
          <p class="mt-1 text-sm text-ink/55">{{ masterclass.session.time }} · {{ masterclass.session.place }}</p>
          <button class="btn btn-sm mt-3" :class="s.rsvp.includes(`w${masterclass.n}`) ? 'btn-ink' : 'btn-line'" @click="rsvp(`w${masterclass.n}`)">{{ s.rsvp.includes(`w${masterclass.n}`) ? 'Going ✓' : 'RSVP' }}</button>
        </div>
      </section>

      <!-- Upcoming -->
      <section data-r class="card p-6 lg:col-span-7">
        <div class="flex items-center justify-between"><h3 class="text-lg font-medium"><span class="idx mr-2">01</span>Upcoming sessions</h3><NuxtLink to="/events" class="text-sm text-ink/55 hover:text-ink">All events →</NuxtLink></div>
        <ul class="mt-3 divide-y divide-ink/[.07]">
          <li v-for="e in upcoming" :key="e.id" class="flex items-center gap-4 py-3">
            <span class="w-12 shrink-0 text-center"><span class="label-mono block text-ink/40">{{ e.month }}</span><span class="text-lg font-semibold">{{ e.day }}</span></span>
            <span class="min-w-0 flex-1"><span class="block truncate text-[14px] font-medium">{{ e.title }}</span><span class="text-xs text-ink/50">{{ e.time }} · {{ e.place }}</span></span>
            <button class="btn btn-sm shrink-0" :class="s.rsvp.includes(e.id) ? 'btn-brand' : 'btn-line'" @click="rsvp(e.id)">{{ s.rsvp.includes(e.id) ? 'Going ✓' : 'RSVP' }}</button>
          </li>
        </ul>
      </section>

      <!-- This week prompt -->
      <section data-r class="card p-6 lg:col-span-7">
        <p class="label-mono text-ink/45">This week</p>
        <h3 class="mt-1 font-hand text-[2.4rem] leading-none text-deep">What is blocking you right now?</h3>
        <form class="mt-4 flex gap-2" @submit.prevent="post">
          <input v-model="blocker" class="field" placeholder="One sentence is enough" maxlength="200">
          <button class="btn btn-ink shrink-0" :disabled="!blocker.trim()" :class="!blocker.trim() && 'opacity-40'">Post</button>
        </form>
        <TransitionGroup tag="ul" class="mt-4 space-y-2" move-class="transition duration-500" enter-from-class="opacity-0 -translate-y-2" enter-active-class="transition duration-500">
          <li v-for="(b, i) in blockers" :key="b.text" class="flex items-start gap-3 rounded-2xl bg-paper p-3">
            <HubAvatar :initials="b.who.initials" :hue="b.who.hue" size="sm" />
            <p class="flex-1 text-sm"><span class="font-medium">{{ b.who.name.split(' ')[0] }}</span> · {{ b.text }}</p>
            <button class="chip shrink-0 bg-white transition hover:bg-mint" @click="b.cheers++"><HubIcon name="fire" :size="13" /> {{ b.cheers }}</button>
          </li>
        </TransitionGroup>
      </section>

      <!-- Co-builders -->
      <section data-r class="card p-6 lg:col-span-5">
        <div class="flex items-center justify-between"><h3 class="text-lg font-medium"><span class="idx mr-2">02</span>Co-builder requests</h3><NuxtLink to="/cofounders" class="text-sm text-ink/55 hover:text-ink">All →</NuxtLink></div>
        <ul class="mt-3 space-y-3">
          <li v-for="m in cobuilders" :key="m.id" class="flex items-center gap-3">
            <HubAvatar :initials="m.initials" :hue="m.hue" />
            <span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">{{ m.building }}</span><span class="text-xs text-ink/50">{{ m.name }} needs a {{ m.needs?.toLowerCase() }}</span></span>
            <button class="btn btn-sm btn-line" @click="toast(toggle('connected', m.id) ? `Request sent to ${m.name.split(' ')[0]}` : 'Request withdrawn')">{{ s.connected.includes(m.id) ? 'Sent' : 'Connect' }}</button>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
