<script setup lang="ts">
// Admin: the full Cohort or Club leaderboard with every part of each score, plus points given by hand.
const toast = useToast()
const { cohortId, cohort } = useAdminScope()
const d = ref<any>(null); const status = ref('idle'); const error = ref('')
const isClub = computed(() => cohort.value?.kind === 'club_track')
async function load() {
  if (!cohortId.value) { d.value = null; status.value = 'ready'; return }
  if (!d.value) status.value = 'loading'
  try { d.value = (await api('leaderboard', { query: { admin: 1, cohortId: cohortId.value } })).data; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch([cohortId, isClub], () => { d.value = null; load() }, { immediate: true })

const cut = ref<number | null>(null)
const since = computed(() => d.value?.since ? new Date(d.value.since).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '')
// True on the last row at or above the cut-off rank.
const lineAfter = (i: number) => { const c = Number(cut.value) || 0, r = d.value.rows[i], n = d.value.rows[i + 1]; return !!c && r.rank <= c && (!n || n.rank > c) }

// Give points by hand.
const form = reactive({ userId: '', kind: '', points: 5, reason: '' }); const saving = ref(false)
watch(d, v => { if (!v) return; if (!v.rows.some((r: any) => r.userId === form.userId)) form.userId = v.rows[0]?.userId ?? ''; if (!form.kind || !(v.giveKinds ?? v.kinds)[form.kind]) form.kind = Object.keys(v.giveKinds ?? v.kinds)[0] ?? ''; if (v.club) { form.kind = 'bonus'; form.points = v.weights.bonusMax } })
watch(() => form.kind, k => { const w = d.value?.weights; if (w) form.points = d.value?.club ? w.bonusMax : k === 'pitch' ? w.pitch : k === 'strategy' ? w.strategy : k === 'penalty' ? -5 : 5 })

// The Club board counts from the Club class's start date. Setting a new date starts a new class: everyone begins at 0 again.
const newStart = ref('')
watch(d, v => { newStart.value = v?.startsOn ? String(v.startsOn).slice(0, 10) : '' })
async function setStart() {
  if (!newStart.value) return
  if (!confirm(`Count Club points from ${newStart.value}? Everything before that date stops counting, so everyone starts again from there.`)) return
  try { await api('cohorts', { method: 'POST', body: { action: 'set-start', cohortId: cohortId.value, startsOn: newStart.value } }); toast('Start date saved.'); await load() }
  catch (e: any) { toast(e.message) }
}
async function award() {
  if (!form.userId) return
  saving.value = true
  try { await api('leaderboard', { method: 'POST', body: { action: 'award', cohortId: cohortId.value, ...form, points: Number(form.points) } }); form.reason = ''; toast('Points added.'); await load() }
  catch (e: any) { toast(e.message) } finally { saving.value = false }
}
const removing = ref('')
async function removeAward(a: any) {
  if (!confirm('Remove these points?')) return
  removing.value = a.id
  try { await api('leaderboard', { method: 'POST', body: { action: 'delete-award', cohortId: cohortId.value, id: a.id } }); toast('Points removed.'); await load() }
  catch (e: any) { toast(e.message) } finally { removing.value = '' }
}

function csv() {
  if (!d.value) return
  const q = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const club = !!d.value.club
  const head = club ? ['Rank', 'Name', 'Email', 'Lessons done', 'Lesson tests', 'Written answers', 'Assignments', 'Builder Log', 'Bonus', 'Total', 'Shown to members']
    : ['Rank', 'Name', 'Email', 'Sessions', 'Assignments', 'Strategy session', 'Pitch card', 'Q&A card', 'Builder Log', 'Other (given by hand)', 'Total']
  const rows = d.value.rows.map((r: any) => club ? [r.rank, r.name, r.email, r.counts.lessons, r.tests, r.written, r.assignments, r.log, r.bonus, r.total, r.shown ? 'Yes' : 'No']
    : [r.rank, r.name, r.email, r.sessions, r.assignments, r.strategy, r.pitches, r.qa, r.log, r.bonus, r.total])
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([[head, ...rows].map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv' }))
  a.download = `${club ? 'club' : 'cohort'}-leaderboard-${(d.value.cohort || 'cohort').replace(/\W+/g, '-')}.csv`; a.click(); URL.revokeObjectURL(a.href)
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Leaderboard & scores" lede="How every Cohort or Club member's points are worked out, the full ranking, and a place to give points for things the Hub cannot see. Effort only, never the size of a startup." />
    <AdminScope :kinds="['program', 'club_track', 'community']">
      <label v-if="d" class="fld w-40">Cut-off after rank<input v-model.number="cut" type="number" min="1" placeholder="e.g. 20"></label>
      <button v-if="d?.rows.length" class="btn btn-sm btn-line" @click="csv">Download ranking (CSV)</button>
    </AdminScope>

    <p v-if="!cohortId" class="card p-8 text-center text-sm text-ink/55">Create a cohort first.</p>
    <HubState v-else skeleton="list" :status="status" :error="error" :rows="6" @retry="load">
      <template v-if="d">
        <p class="mb-3 text-sm text-ink/60"><b :class="d.ranking ? 'text-green-700' : ''">Ranking is {{ d.ranking ? 'on' : 'off' }}</b>:
          {{ d.ranking ? 'members see the top 10 and their own rank.' : 'members see a plain list with no points. Turn it on from Admin home.' }} Points count from <b>{{ since }}</b>.</p>
        <template v-if="d.club">
          <div class="card mb-4 flex flex-wrap items-end gap-3 p-5 text-sm">
            <label class="fld w-48">Count Club points from<input v-model="newStart" type="date"></label>
            <button class="btn btn-sm btn-line" :disabled="!newStart || newStart === String(d.startsOn || '').slice(0, 10)" @click="setStart">Save date</button>
            <p class="min-w-60 flex-1 text-ink/55">Starting a new Club class? Pick its first day: everyone starts again from 0. {{ d.shownCount }} of {{ d.rows.length }} members are shown to other members.</p>
          </div>
          <details class="card mb-4 p-5 text-sm">
            <summary class="cursor-pointer font-semibold">How Club points are worked out</summary>
            <ul class="mt-3 grid list-disc gap-1.5 pl-5 text-ink/70">
              <li>Each lesson's multiple-choice test gives up to <b>{{ d.weights.lessonTest }}</b> points: their score as a share of {{ d.weights.lessonTest }} (80% = 4).</li>
              <li>Each lesson's written answer gives up to <b>{{ d.weights.lessonWritten }}</b> points: your mark out of 5 in Class progress.</li>
              <li>Each assignment gives up to <b>{{ d.weights.assignment }}</b> points: your mark out of 10. A late one loses 4 marks only if it has a due date.</li>
              <li><b>{{ d.weights.logEntry }}</b> point for each Builder Log entry, at most <b>{{ d.weights.logPerWeekMax }}</b> a week.</li>
              <li>A bonus of up to <b>{{ d.weights.bonusMax }}</b> points at a time, given below with a reason.</li>
              <li>Ties share a rank. Members who chose not to be shown are left off what other members see.</li>
            </ul>
          </details>
          <AdminTable :rows="d.rows" row-key="userId" empty="Nobody is in the Club class yet." :search="r => `${r.name} ${r.email}`"
            :columns="[{ key: 'rank', label: 'Rank' }, { key: 'name', label: 'Member' }, { key: 'lessons', label: 'Lessons' }, { key: 'tests', label: 'Tests' }, { key: 'written', label: 'Written' }, { key: 'assignments', label: 'Assignments' }, { key: 'log', label: 'Builder Log' }, { key: 'bonus', label: 'Bonus' }, { key: 'total', label: 'Total' }]">
            <template #cell-rank="{ row }"><b>{{ row.rank }}</b><span v-if="lineAfter(d.rows.indexOf(row))" class="chip mt-1 block bg-coral/30 text-[11px]">Cut-off line</span></template>
            <template #cell-name="{ row }">{{ row.name }}<small class="block text-ink/50">{{ row.email }}<span v-if="!row.shown"> · hidden from members</span></small></template>
            <template #cell-lessons="{ row }">{{ row.counts.lessons }}<small v-if="row.counts.lessons > row.counts.writtenMarked" class="block text-ink/50">{{ row.counts.lessons - row.counts.writtenMarked }} to mark</small></template>
            <template #cell-total="{ row }"><b>{{ row.total }}</b></template>
          </AdminTable>
        </template>
        <template v-else>
        <details class="card mb-4 p-5 text-sm">
            <summary class="cursor-pointer font-semibold">How points are worked out</summary>
            <ul class="mt-3 grid list-disc gap-1.5 pl-5 text-ink/70">
              <li><b>{{ d.weights.masterclass }}</b> points for each masterclass attended, <b>{{ d.weights.webinar }}</b> for each webinar.</li>
              <li>Each week is worth <b>{{ d.weights.assignmentWeek }}</b> points: the average of its assignments marked out of 10, an undone one counts as 0. A late hand-in loses <b>{{ d.weights.lateMarks }}</b> marks (deadline: the assignment's due date, or {{ d.weights.dueDays }} days after the week's last live session).</li>
              <li><b>{{ d.weights.strategy }}</b> points for each weekly strategy session ticked in Member notes.</li>
              <li>From week 2, a pitch scoring card (deck, presentation, timing, answering questions, each 1 to 5) gives up to <b>{{ d.weights.pitchCard }}</b> points a week.</li>
              <li><b>{{ d.weights.logEntry }}</b> point for each Builder Log entry, at most <b>{{ d.weights.logPerWeekMax }}</b> a week.</li>
              <li>Ties share a rank. Points given by hand show under "Other".</li>
            </ul>
          </details>

          <AdminTable :rows="d.rows" row-key="userId" empty="Nobody is in this cohort yet." :search="r => `${r.name} ${r.email}`"
            :columns="[{ key: 'rank', label: 'Rank' }, { key: 'name', label: 'Member' }, { key: 'sessions', label: 'Sessions' }, { key: 'assignments', label: 'Assignments' }, { key: 'strategy', label: 'Strategy' }, { key: 'pitches', label: 'Pitch' }, { key: 'qa', label: 'Q&A' }, { key: 'other', label: 'Other' }, { key: 'total', label: 'Total' }]">
            <template #cell-rank="{ row }"><b>{{ row.rank }}</b><span v-if="lineAfter(d.rows.indexOf(row))" class="chip mt-1 block bg-coral/30 text-[11px]">Cut-off line</span></template>
            <template #cell-name="{ row }">{{ row.name }}<small class="block text-ink/50">{{ row.email }}</small></template>
            <template #cell-other="{ row }">{{ row.log + row.bonus }}</template>
            <template #cell-total="{ row }"><b>{{ row.total }}</b></template>
          </AdminTable>
        </template>

        <section class="card mt-6 p-6" :class="{ 'opacity-60': !d.awardsOn }">
          <h2 class="font-semibold">Give points</h2>
          <p v-if="d.club" class="mt-1 text-sm text-ink/55">A bonus of 1 to {{ d.weights.bonusMax }} points for things the Hub cannot see, like helping others in the community or sharing a win.</p>
          <p v-else class="mt-1 text-sm text-ink/55">For anything extra: a bonus, or a penalty (use a negative number). Strategy sessions, pitch and Q&amp;A are done in Member notes.</p>
          <p v-if="!d.awardsOn" class="mt-3 rounded-2xl bg-coral/25 p-4 text-sm">Adding points is not switched on yet. Run the Setup check on Admin home and click Fix it for me.</p>
          <form class="mt-4 flex flex-wrap items-end gap-3" @submit.prevent="award">
            <label class="fld min-w-52">Member<select v-model="form.userId"><option v-for="r in d.rows" :key="r.userId" :value="r.userId">{{ r.name }}</option></select></label>
            <label v-if="!d.club" class="fld min-w-40">For<select v-model="form.kind"><option v-for="(l, k) in (d.giveKinds ?? d.kinds)" :key="k" :value="k">{{ l }}</option></select></label>
            <label class="fld w-24">Points<input v-model.number="form.points" type="number" :min="d.club ? 1 : undefined" :max="d.club ? d.weights.bonusMax : undefined"></label>
            <label class="fld min-w-52 flex-1">Reason (optional)<input v-model="form.reason" maxlength="200" :placeholder="d.club ? 'e.g. Helped others in the community chat' : 'e.g. Pitched at the kickoff'"></label>
            <button class="btn btn-sm btn-ink" :disabled="saving || !d.awardsOn || !form.userId">{{ saving ? 'Saving…' : 'Add points' }}</button>
          </form>
          <p v-if="!d.club && d.awards.some((a: any) => a.kind === 'pitch' || a.kind === 'strategy')" class="mt-5 rounded-2xl bg-sand p-3 text-sm">
            Some points below were given by hand for a pitch or a strategy session. Pitches are now scored only by the pitch card in Member notes, so hand-given pitch points no longer count (they are marked below). A hand-given strategy session still counts: if the person also has the strategy tick for that week, remove the hand-given one.</p>
          <div v-if="d.awards.length" class="mt-5 grid gap-2">
            <div v-for="a in d.awards" :key="a.id" class="flex flex-wrap items-center gap-3 rounded-2xl bg-paper/70 px-4 py-2.5 text-sm">
              <b>{{ a.name }}</b><span class="chip">{{ d.kinds[a.kind] || a.kind }}</span>
              <span :class="a.kind === 'pitch' && !d.club ? 'text-ink/40 line-through' : a.points < 0 ? 'text-red-700' : 'text-green-700'">{{ a.points > 0 ? '+' : '' }}{{ a.points }}</span><span v-if="a.kind === 'pitch' && !d.club" class="text-xs text-ink/50">not counted</span>
              <span class="min-w-0 flex-1 text-ink/60">{{ a.reason }}</span>
              <button class="btn btn-sm btn-line" :disabled="removing === a.id" @click="removeAward(a)">Remove</button>
            </div>
          </div>
        </section>
      </template>
    </HubState>
  </div>
</template>
