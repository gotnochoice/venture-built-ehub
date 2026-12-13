<script setup lang="ts">
import { events } from '~/data/events'
const { s } = useHub(); const toast = useToast()
const root = ref<HTMLElement>(); useReveal(root)
const next = events.find(e => !e.past && e.week)!
const code = ref('')
const record = computed(() => events.filter(e => e.week && e.week <= currentWeek))
const rate = computed(() => Math.round(s.value.checkins.length / Math.max(1, record.value.length) * 100))
function checkIn() {
  if (code.value.trim().length < 4) return toast('Enter the 4-character code on screen')
  if (!s.value.checkins.includes(next.id)) s.value.checkins.push(next.id)
  code.value = ''; toast('Checked in. See you inside.')
}
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Attendance" title="Check in to today’s session" lede="Check-in opens an hour before each session. In person, scan the QR at the door or type the code on screen." />
    <div class="grid gap-4 lg:grid-cols-12">
      <section data-r class="relative overflow-hidden rounded-[18px] bg-ink p-6 text-white md:p-8 lg:col-span-7">
        <div class="bg-grid-dark absolute inset-0 opacity-50" />
        <div class="relative flex flex-wrap items-center gap-8">
          <div class="grid size-36 place-items-center rounded-3xl bg-white text-ink"><HubIcon name="qr" :size="96" /></div>
          <div class="min-w-0 flex-1">
            <p class="label-mono text-white/50">Next · Week {{ next.week }}</p>
            <h2 class="mt-2 text-xl font-semibold leading-snug">{{ next.title }}</h2>
            <p class="mt-1 text-sm text-white/60">{{ next.date }}, {{ next.time }} · {{ next.place }}</p>
            <div v-if="s.checkins.includes(next.id)" class="mt-5 inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm text-ink"><HubIcon name="check" :size="16" /> You’re checked in</div>
            <form v-else class="mt-5 flex max-w-sm gap-2" @submit.prevent="checkIn">
              <input v-model="code" maxlength="6" class="h-11 min-w-0 flex-1 rounded-full bg-white/10 px-4 font-mono uppercase tracking-[.3em] text-white outline-none placeholder:tracking-normal placeholder:text-white/40 focus:bg-white/15" placeholder="Code">
              <button class="btn btn-brand">Check in</button>
            </form>
          </div>
        </div>
      </section>
      <section data-r class="card flex flex-col justify-between p-6 lg:col-span-5">
        <p class="label-mono text-ink/45">Your rate</p>
        <p class="text-6xl font-semibold tracking-tight">{{ rate }}<span class="text-2xl text-ink/40">%</span></p>
        <p class="text-sm text-ink/55">{{ s.checkins.length }} of {{ record.length }} sessions so far.</p>
      </section>
      <section data-r class="card p-6 lg:col-span-12">
        <h3 class="font-semibold">Your record</h3>
        <ul class="mt-3 divide-y divide-ink/[.07]">
          <li v-for="e in record" :key="e.id" class="flex items-center gap-4 py-3 text-sm">
            <span class="label-mono w-16 text-ink/45">Week {{ e.week }}</span><span class="flex-1">{{ e.title }}</span><span class="text-ink/50">{{ e.date }}</span>
            <span class="chip" :class="s.checkins.includes(e.id) ? 'bg-mint' : ''">{{ s.checkins.includes(e.id) ? 'Present' : e.past ? 'Absent' : 'Upcoming' }}</span>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
