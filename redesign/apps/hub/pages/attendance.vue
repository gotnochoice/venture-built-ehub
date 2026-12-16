<script setup lang="ts">
const toast = useToast()
const cohort = useCohort()
// The API lists sessions newest first; show them in course order, Week 1 at the top.
const byStart = (a: any, b: any) => +new Date(a.starts_at) - +new Date(b.starts_at)
const rec = useHubData('attendance', () => api('attendance', { query: { mine: 1 } }).then(r => { r.data?.sessions?.list?.sort(byStart); return r.data }), null as any)
const root = ref<HTMLElement>(); useReveal(root, () => rec.status.value)
const live = cohort.live
const next = computed(() => live.value ?? cohort.upcoming.value[0])
const code = ref(''); const busy = ref(false)
async function checkIn() {
  if (!live.value) return
  busy.value = true
  try { await cohort.checkIn(live.value, code.value); code.value = ''; toast('Checked in. See you inside.'); rec.refresh() }
  catch (e: any) { toast(e.message) } finally { busy.value = false }
}
const rate = computed(() => rec.data.value?.rate ?? 0)
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Attendance" title="Check in to today’s session" lede="Check-in opens an hour before each session. In person, scan the QR at the door or type the code on screen." />
    <div class="grid gap-4 lg:grid-cols-12">
      <section data-r class="relative overflow-hidden rounded-[22px] bg-ink p-6 text-white md:p-8 lg:col-span-7">
        <div class="bg-grid-dark absolute inset-0 opacity-50" />
        <div class="relative flex flex-wrap items-center gap-8">
          <div class="grid size-36 place-items-center rounded-3xl bg-white text-ink"><HubIcon name="qr" :size="96" /></div>
          <div v-if="next" class="min-w-0 flex-1">
            <p class="label-mono text-white/50">{{ live ? 'Happening now' : 'Next' }} · Week {{ next.week_number }}</p>
            <h2 class="mt-2 text-xl font-semibold leading-snug">{{ next.title }}</h2>
            <p class="mt-1 text-sm text-white/60">{{ fmtWhen(next.starts_at) }} · {{ next.location || 'Online' }}</p>
            <div v-if="next.my_checked_in" class="mt-5 inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm text-ink"><HubIcon name="check" :size="16" /> You’re checked in</div>
            <form v-else-if="live" class="mt-5 flex max-w-sm gap-2" @submit.prevent="checkIn">
              <input v-if="live.scope !== 'network'" v-model="code" maxlength="12" class="h-11 min-w-0 flex-1 rounded-full bg-white/10 px-4 font-mono uppercase tracking-[.3em] text-white outline-none placeholder:tracking-normal placeholder:text-white/40 focus:bg-white/15" placeholder="Code">
              <button class="btn btn-brand" :disabled="busy">Check in</button>
            </form>
            <p v-else class="mt-5 text-sm text-white/50">Check-in opens an hour before it starts.</p>
          </div>
          <p v-else class="text-white/60">No sessions coming up.</p>
        </div>
      </section>
      <section data-r class="card flex flex-col justify-between p-6 lg:col-span-5">
        <p class="label-mono text-ink/45">Your attendance</p>
        <template v-if="rec.status.value === 'ready' && !rec.data.value">
          <p class="mt-3 text-sm text-ink/60">We couldn't find a Cohort or Club class you've been admitted to, so there's no attendance to show yet. If you think that's wrong, message the team so they can check your place.</p>
        </template>
        <template v-else>
          <p class="text-6xl font-semibold tracking-tight">{{ rate }}<span class="text-2xl text-ink/40">%</span></p>
          <p v-if="rec.data.value" class="text-sm text-ink/55">{{ rec.data.value.sessions.joined }} of {{ rec.data.value.sessions.held }} sessions so far.</p>
        </template>
      </section>
      <section data-r class="card p-6 lg:col-span-12">
        <h3 class="font-semibold">Your record</h3>
        <HubState skeleton="list" :status="rec.status.value" :error="rec.error.value" :empty="!rec.data.value?.sessions.list.length" empty-text="No sessions held yet." :rows="1" @retry="rec.refresh()">
          <ul class="mt-3 divide-y divide-ink/[.07]">
            <li v-for="e in rec.data.value.sessions.list" :key="e.id" class="flex items-center gap-4 py-3 text-sm">
              <span class="label-mono w-24 text-ink/45">{{ e.format }}</span><span class="flex-1">{{ e.title }}</span><span class="text-ink/50">{{ fmtDate(e.starts_at) }}</span>
              <span class="chip" :class="e.attended ? 'bg-mint' : 'bg-coral/30'">{{ e.attended ? 'Present' : 'Absent' }}</span>
            </li>
          </ul>
        </HubState>
      </section>
    </div>
  </div>
</template>
