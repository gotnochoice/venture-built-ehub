<script setup lang="ts">
const toast = useToast()
const cohort = useCohort()
const { user } = useAuth()
const tab = ref<'upcoming' | 'past'>('upcoming')
// Besides your own class's sessions: every session in the chapter that is open to everyone (webinars and events), so Club
// and Community members see them too, with their recordings and registration links.
const chapterId = computed(() => cohort.data.value.membership?.chapter_id || user.value?.chapterId || '')
const open = useHubData('events-open', () => chapterId.value ? api('sessions', { query: { chapterId: chapterId.value, scope: 'network' } }).then(r => r.data ?? []) : Promise.resolve([]), [] as any[])
watch(chapterId, (id, was) => { if (id && id !== was) open.refresh() })
const mine = computed(() => new Set(cohort.data.value.sessions.map((s: any) => s.id)))   // sessions of your own class: their week number means something to you
const list = computed(() => {
  const now = Date.now() - 3 * 3600e3
  const seen = new Set<string>()
  const all = [...cohort.data.value.sessions, ...open.data.value].filter((s: any) => !seen.has(s.id) && seen.add(s.id))
    .sort((a: any, b: any) => +new Date(a.starts_at) - +new Date(b.starts_at))
  return tab.value === 'past' ? all.filter(s => +new Date(s.starts_at) < now).reverse() : all.filter(s => +new Date(s.starts_at) >= now)
})
const root = ref<HTMLElement>(); useReveal(root, () => [tab.value, cohort.status.value, open.status.value])
async function rsvp(s: any) {
  const going = s.my_rsvp_status !== 'going'
  try { await api('rsvps', { method: 'POST', body: { sessionId: s.id, status: going ? 'going' : 'cancelled' } }); s.my_rsvp_status = going ? 'going' : 'cancelled'; toast(going ? 'You’re going' : 'RSVP removed') } catch (e: any) { toast(e.message) }
}
</script>

<template>
  <div ref="root">
    <HubHead eyebrow="Events & sessions" title="Where to be, and when" lede="Masterclasses in person at Opolo Hub, webinars online. Times are Lagos time.">
      <div class="tabs" role="tablist">
        <button v-for="t in (['upcoming', 'past'] as const)" :key="t" role="tab" class="tab capitalize" :aria-selected="tab === t" @click="tab = t">{{ t }}</button>
      </div>
    </HubHead>
    <HubState skeleton="list" :status="cohort.status.value === 'ready' ? open.status.value === 'loading' && !open.data.value.length ? 'loading' : 'ready' : cohort.status.value" :error="cohort.error.value" :empty="!list.length" :empty-text="tab === 'past' ? 'No past sessions yet.' : 'Nothing scheduled right now.'" :rows="3" @retry="cohort.refresh()">
      <ul class="space-y-3">
        <li v-for="e in list" :key="e.id + tab" data-r class="card flex flex-wrap items-center gap-5 p-4 pr-5 md:flex-nowrap">
          <div class="grid h-20 w-20 shrink-0 place-items-center rounded-2xl text-center" :class="e.format === 'masterclass' ? 'bg-sand' : 'bg-sky'">
            <div><p class="label-mono">{{ fmtMonth(e.starts_at) }}</p><p class="text-3xl font-semibold leading-none">{{ fmtDay(e.starts_at) }}</p></div>
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap gap-1.5"><span v-if="e.week_number && mine.has(e.id)" class="chip">Week {{ e.week_number }}</span><span class="chip" :class="e.format === 'masterclass' ? 'bg-sand/60' : 'bg-sky/60'">{{ e.format }}</span><span class="chip">{{ e.scope === 'network' ? 'Open to everyone' : 'Your class only' }}</span></div>
            <h3 class="mt-2 font-semibold leading-snug">{{ e.title }}</h3>
            <p class="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-ink/55"><span class="inline-flex items-center gap-1"><HubIcon name="clock" :size="14" />{{ fmtTime(e.starts_at) }}</span><span class="inline-flex items-center gap-1"><HubIcon name="pin" :size="14" />{{ e.location || 'Online' }}</span></p>
          </div>
          <template v-if="tab === 'past'">
            <a v-if="e.recording_url" :href="e.recording_url" target="_blank" rel="noopener" class="btn btn-line shrink-0"><HubIcon name="play" :size="14" /> Recording</a>
            <span class="chip">{{ e.my_checked_in ? 'Attended ✓' : 'Ended' }}</span>
          </template>
          <div v-else class="flex shrink-0 flex-wrap gap-2">
            <a v-if="e.registration_url" :href="e.registration_url" target="_blank" rel="noopener" class="btn btn-brand">Register ↗</a>
            <HubCalendar :event="e" />
            <a v-if="e.meeting_link" :href="e.meeting_link" target="_blank" rel="noopener" class="btn btn-line">Join</a>
            <button v-if="!e.registration_url" class="btn" :class="e.my_rsvp_status === 'going' ? 'btn-brand' : 'btn-line'" @click="rsvp(e)">{{ e.my_rsvp_status === 'going' ? 'Going ✓' : 'RSVP' }}</button>
          </div>
        </li>
      </ul>
    </HubState>
  </div>
</template>
