<script setup lang="ts">
// Admin: member notes. Per person and week: tick the strategy session, fill the pitch scoring card (from week 2) and write a private note. Everything saves by itself.
const toast = useToast()
const { cohortId, cohort } = useAdminScope()
const mode = ref<'week' | 'person'>('week')
const weekId = ref(''); const userId = ref(''); const q = ref('')

// The weeks and people of the cohort, for the two pickers.
const meta = ref<any>(null); const metaErr = ref('')
async function loadMeta() {
  meta.value = null; metaErr.value = ''; rows.value = []
  if (!cohortId.value) return
  try {
    const d = (await api('weeks', { query: { membernotes: 1, cohortId: cohortId.value } })).data; meta.value = d
    if (!d.weeks.some((w: any) => w.weekId === weekId.value)) weekId.value = (d.weeks.find((w: any) => w.weekNumber === 1) ?? d.weeks[0])?.weekId ?? ''
    if (!d.people.some((p: any) => p.userId === userId.value)) userId.value = d.people[0]?.userId ?? ''
    load()
  } catch (e: any) { metaErr.value = e.message }
}
const wl = (n: number) => n === 99 ? 'Final' : `Week ${n}`

// One row per person (by week) or per week (by person).
const rows = ref<any[]>([]); const card = ref<any>(null); const person = ref<any>(null); const status = ref('idle'); const error = ref('')
const row = (x: any, w: any, def: any) => reactive({ key: `${w.weekId}:${x.userId}`, weekId: w.weekId, userId: x.userId, title: x.title, sub: x.sub, attended: x.attended, sessions: x.sessions,
  strategy: !!x.strategy, note: x.note?.body ?? '', last: x.note?.body ?? '', state: x.note ? `Last saved ${fmtWhen(x.note.updatedAt)}${x.note.by ? ' by ' + x.note.by : ''}` : '',
  cards: !!x.cards, def, pitch: (Array.isArray(x.pitch) ? x.pitch : [null, null, null, null]).map((v: any) => v == null ? '' : String(v)), cardState: '', timer: 0 as any })
async function load() {
  if (!cohortId.value || !meta.value) return
  const id = mode.value === 'week' ? weekId.value : userId.value; if (!id) { rows.value = []; status.value = 'ready'; return }
  status.value = 'loading'
  try {
    const d = (await api('weeks', { query: { membernotes: 1, cohortId: cohortId.value, ...(mode.value === 'week' ? { weekId: id } : { userId: id }) } })).data
    card.value = d.card ?? null
    if (mode.value === 'week') {
      person.value = null
      rows.value = d.people.map((x: any) => row({ ...x, title: x.name, sub: x.email, sessions: d.week.sessions, cards: d.week.cards }, { weekId: id }, d.card))
    } else {
      person.value = d.person
      rows.value = d.weeks.map((w: any) => row({ ...w, userId: id, title: wl(w.weekNumber), sub: w.title }, w, w.def ? { ...d.card, ...w.def } : d.card))
    }
    status.value = 'ready'; error.value = ''
  } catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch(cohortId, loadMeta, { immediate: true })
watch([mode, weekId, userId], load)

const shown = computed(() => !q.value.trim() || mode.value === 'person' ? rows.value : rows.value.filter(r => r.title.toLowerCase().includes(q.value.trim().toLowerCase())))
const summary = computed(() => {
  const n = rows.value.length, notes = rows.value.filter(r => r.note.trim()).length, strat = rows.value.filter(r => r.strategy).length
  const cards = rows.value.filter(r => r.cards && r.def), done = cards.filter(r => r.pitch.every((v: string) => v !== '')).length
  return `${notes} of ${n} ${mode.value === 'week' ? 'people have a note for this week' : 'weeks have a note for this person'}. Strategy session ticked: ${strat} of ${n}.${cards.length ? ` Pitch cards done: ${done} of ${cards.length}.` : ''}`
})

// Saving: the note a moment after you stop typing, the tick and the card straight away.
function typed(r: any) { r.state = 'Typing…'; clearTimeout(r.timer); r.timer = setTimeout(() => saveNote(r), 1200) }
async function saveNote(r: any) {
  clearTimeout(r.timer); if (r.note === r.last) return
  const text = r.note; r.state = 'Saving…'
  try { await api('weeks', { method: 'POST', body: { action: 'save-member-note', weekId: r.weekId, userId: r.userId, body: text } }); r.last = text; r.state = 'Saved just now' }
  catch (e: any) { r.state = 'Not saved: ' + e.message }
}
async function tick(r: any) {
  const want = r.strategy
  try { await api('weeks', { method: 'POST', body: { action: 'tick-member', weekId: r.weekId, userId: r.userId, field: 'strategy', value: want } }) }
  catch (e: any) { r.strategy = !want; toast('Not saved: ' + e.message) }
}
const avgOf = (vals: number[]) => (vals.reduce((a, b) => a + b, 0) / 4).toFixed(2).replace(/\.?0+$/, '')
const pointsOf = (vals: number[], def: any) => (vals.reduce((a, b) => a + b, 0) / 20 * (def?.weights?.pitch ?? 0)).toFixed(1).replace(/\.0$/, '')
async function scoreCard(r: any) {
  const full = r.pitch.every((v: string) => v !== ''), none = r.pitch.every((v: string) => v === '')
  if (!full && !none) { r.cardState = 'Fill all four to save'; return }
  const vals = r.pitch.map(Number); r.cardState = 'Saving…'
  try {
    await api('weeks', { method: 'POST', body: { action: 'score-card', weekId: r.weekId, userId: r.userId, kind: 'pitch', scores: full ? vals : null } })
    r.cardState = full ? `Average ${avgOf(vals)} out of 5 = ${pointsOf(vals, r.def)} points` : 'Cleared'
  } catch (e: any) { r.cardState = 'Not saved: ' + e.message }
}
// "Hide all scoring cards": folds or opens every card on the page at once.
const list = ref<HTMLElement | null>(null); const anyCardOpen = ref(true)
function toggleCards() {
  const cards = Array.from(list.value?.querySelectorAll<HTMLDetailsElement>('details.mn-card') ?? [])
  const open = cards.some(c => c.open); cards.forEach(c => { c.open = !open }); anyCardOpen.value = !open
}
watch(rows, () => { anyCardOpen.value = true })
onBeforeUnmount(() => rows.value.forEach(r => { if (r.note !== r.last) saveNote(r) }))
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Member notes" lede="For each person and each weekly session: tick their strategy session, fill in their pitch scoring card (from week 2: pitch deck, presentation, keeping to time and answering questions, each 1 to 5) and write a private note. These give points on the leaderboard. Only the team sees this page. Everything saves by itself." />
    <AdminScope :kinds="['program', 'community']">
      <div class="tabs" role="tablist">
        <button class="tab" role="tab" :aria-selected="mode === 'week'" @click="mode = 'week'">By week</button>
        <button class="tab" role="tab" :aria-selected="mode === 'person'" @click="mode = 'person'">By person</button>
      </div>
    </AdminScope>

    <p v-if="!cohortId" class="card p-8 text-center text-sm text-ink/55">Create a cohort first.</p>
    <p v-else-if="cohort?.kind === 'club_track'" class="card p-8 text-center text-sm text-ink/55">Member notes are for cohorts, not the Club. Pick a cohort above.</p>
    <p v-else-if="metaErr" class="card p-8 text-center text-sm text-red-700">{{ metaErr }}</p>
    <template v-else-if="meta">
      <div class="mb-4 flex flex-wrap items-end gap-3">
        <label v-if="mode === 'week'" class="fld min-w-64">Week<select v-model="weekId"><option v-for="w in meta.weeks" :key="w.weekId" :value="w.weekId">{{ wl(w.weekNumber) }} · {{ w.title }}</option></select></label>
        <label v-else class="fld min-w-64">Person<select v-model="userId"><option v-for="p in meta.people" :key="p.userId" :value="p.userId">{{ p.name }}{{ p.notes ? ` (${p.notes} note${p.notes === 1 ? '' : 's'})` : '' }}</option></select></label>
        <label v-if="mode === 'week'" class="fld min-w-48">Find a name<input v-model="q" type="search" placeholder="Type a name"></label>
      </div>

      <HubState skeleton="list" :status="status" :error="error" :rows="4" :empty="!rows.length" :empty-text="mode === 'week' ? (meta.weeks.length ? 'Nobody is in this cohort yet.' : 'This cohort has no weeks yet.') : 'Nobody is in this cohort yet.'" @retry="load">
        <p class="mb-3 text-sm text-ink/55">{{ summary }}</p>
        <h2 v-if="person" class="mb-3 font-semibold">{{ person.name }} <span class="font-normal text-ink/50">{{ person.email }}</span></h2>
        <p v-if="mode === 'week' && card?.focus && rows[0]?.cards" class="mb-3 rounded-2xl bg-mint p-3 text-sm">This week's scoring cards are about <b>{{ card.focus }}</b>: score each person on that week's work.</p>
        <button v-if="mode === 'week' && rows[0]?.cards && rows[0]?.def" class="btn btn-sm btn-line mb-3" @click="toggleCards">{{ anyCardOpen ? 'Hide all scoring cards' : 'Show all scoring cards' }}</button>
        <div ref="list" class="grid gap-3">
          <article v-for="r in shown" :key="r.key" class="card grid gap-4 p-5 md:grid-cols-[240px_1fr]">
            <div>
              <p class="font-semibold">{{ r.title }}</p><p class="text-xs text-ink/50">{{ r.sub }}</p>
              <span class="chip mt-2" :class="!r.sessions ? '' : r.attended ? 'bg-mint' : 'bg-coral/30'">{{ !r.sessions ? 'No live session' : r.attended ? `Attended${r.sessions > 1 ? ` ${r.attended}/${r.sessions}` : ''}` : 'Did not attend' }}</span>
              <label class="mt-3 flex items-center gap-2 text-sm"><input v-model="r.strategy" type="checkbox" @change="tick(r)"> Strategy session done</label>
            </div>
            <div>
              <textarea v-model="r.note" class="field" rows="3" placeholder="Write about how they did..." @input="typed(r)" @blur="saveNote(r)" />
              <p class="mt-1 text-xs" :class="r.state.startsWith('Not saved') ? 'text-red-700' : 'text-ink/45'">{{ r.state }}</p>
            </div>
            <details v-if="r.cards && r.def" open class="mn-card rounded-2xl bg-paper p-4 md:col-span-2">
              <summary class="cursor-pointer text-sm font-semibold">Pitch scoring card <span class="font-normal text-ink/55">· score each from 1 to 5; the average out of 5 is their pitch score</span></summary>
              <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label v-for="(label, i) in r.def.pitch" :key="i" class="fld">{{ label }}
                  <select v-model="r.pitch[i]" @change="scoreCard(r)"><option value="">-</option><option v-for="n in 5" :key="n" :value="String(n)">{{ n }}</option></select></label>
              </div>
              <p class="mt-2 text-xs text-ink/55">{{ r.cardState || (r.pitch.every((v: string) => v !== '') ? `Average ${avgOf(r.pitch.map(Number))} out of 5` : 'Fill all four to save') }}</p>
            </details>
          </article>
        </div>
      </HubState>
    </template>
    <HubSkeleton v-else variant="list" :rows="4" />
  </div>
</template>
