<script setup lang="ts">
// Admin: class progress. A grid of who has done which lesson and assignment; tap a box to read the work and approve it or send it back.
const toast = useToast()
const { cohortId } = useAdminScope()

const data = ref<any>(null); const setupOff = ref(false); const status = ref('idle'); const error = ref('')
async function load() {
  if (!cohortId.value) { data.value = null; status.value = 'ready'; return }
  if (!data.value) status.value = 'loading'
  try {
    const r: any = await api('submissions', { query: { gradebook: 1, cohortId: cohortId.value } })
    setupOff.value = r.setup === false; data.value = r.data ?? null; status.value = 'ready'; error.value = ''
  } catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch(cohortId, () => { data.value = null; load() }, { immediate: true })

const items = computed<any[]>(() => data.value?.items ?? [])
const students = computed<any[]>(() => data.value?.students ?? [])
const behind = computed(() => students.value.filter(s => s.overdue > 0))
const avg = computed(() => students.value.length && items.value.length ? Math.round(students.value.reduce((t, s) => t + s.done / items.value.length, 0) / students.value.length * 100) : 0)
const waiting = computed(() => students.value.reduce((t, s) => t + s.cells.filter((c: any) => c && c.status === 'submitted').length, 0))
const wk = (n: number) => n === 99 ? 'F' : String(n)

// What a box shows: [text, colour class]. Empty boxes past their due date are overdue.
function cellOf(c: any, it: any): [string, string] {
  if (!c) return it.due_at && +new Date(it.due_at) < Date.now() ? ['!', 'bg-coral/40 text-red-800'] : ['–', 'text-ink/30']
  if (c.status === 'approved') return c.late ? ['Late', 'bg-sand'] : [c.score != null && it.kind === 'lesson' ? `${c.score}%` : '✓', 'bg-mint']
  return c.status === 'needs_revision' ? ['Back', 'bg-coral/25'] : ['Wait', 'bg-sky']
}
const LEGEND: [string, string, string][] = [['✓', 'bg-mint', 'done on time'], ['Late', 'bg-sand', 'done late'], ['Wait', 'bg-sky', 'waiting for you'], ['Back', 'bg-coral/25', 'sent back'], ['!', 'bg-coral/40 text-red-800', 'overdue'], ['–', 'text-ink/30', 'not yet']]

async function copyBehind() {
  const list = behind.value.map(s => s.email).join(', ')
  try { await navigator.clipboard.writeText(list); toast('Copied. Paste into the BCC line.') } catch { window.prompt('Copy these emails', list) }
}
function downloadCsv() {
  const d = data.value; if (!d) return
  const q = (v: any) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"', n = items.value.length
  const head = ['Student', 'Email', 'Done', 'Overdue', ...items.value.map(it => `W${it.week_number}: ${it.title}`)]
  const rows = students.value.map(s => [s.name, s.email, `${s.done}/${n}`, s.overdue, ...s.cells.map((c: any) => !c ? '' : c.status === 'approved' ? (c.late ? 'Late' : 'Done') + (c.score != null ? ` ${c.score}%` : '') : c.status)])
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([[head, ...rows].map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv' })); a.download = `class-progress-${(d.cohort || 'class').replace(/\W+/g, '-')}.csv`; a.click(); URL.revokeObjectURL(a.href)
}

// ---- one hand-in ----
const subId = ref(''); const show = computed({ get: () => !!subId.value, set: v => { if (!v) subId.value = '' } })
const detail = ref<any>(null); const detailErr = ref(''); const comment = ref(''); const note = ref(''); const busy = ref(false); const mark = ref('')
async function openSub(id: string) {
  subId.value = id; detail.value = null; detailErr.value = ''; comment.value = ''; note.value = ''; mark.value = ''
  try { detail.value = (await api('submissions', { query: { detail: id } })).data; mark.value = detail.value?.mark != null ? String(detail.value.mark) : '' } catch (e: any) { detailErr.value = e.message }
}
const qs = computed<any[]>(() => Array.isArray(detail.value?.questions) ? detail.value.questions : [])
const ans = computed<Record<string, any>>(() => detail.value?.answers?.answers ?? {})
const summary = computed<string>(() => detail.value?.answers?.summary ?? '')
// A lesson's written answer is marked out of 5 (optional, for the Club leaderboard); an assignment out of 10 (needed to approve).
const isLesson = computed(() => detail.value?.kind === 'lesson')
const outOf = computed(() => isLesson.value ? 5 : 10)
async function decide(st: 'approved' | 'needs_revision') {
  const c = comment.value.trim()
  if (st === 'needs_revision' && !c) { note.value = 'Write what they should fix, so they know what to change.'; return }
  if (st === 'approved' && !isLesson.value && mark.value === '') { note.value = 'Choose a mark out of 10 before you approve.'; return }
  busy.value = true; note.value = ''
  try { await api('reviews', { method: 'POST', body: { submissionId: subId.value, status: st, comment: c || null, mark: st === 'approved' && mark.value !== '' ? Number(mark.value) : null } }); toast(st === 'approved' ? 'Approved' : 'Sent back with feedback'); subId.value = ''; load() }
  catch (e: any) { note.value = e.message } finally { busy.value = false }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Class progress" lede="Who has done which lesson and assignment. Tap a box to read what they handed in and send it back with feedback." />
    <AdminScope>
      <button class="btn btn-sm btn-line" :disabled="!behind.length" @click="copyBehind">Copy emails of the {{ behind.length }} who are behind</button>
      <button class="btn btn-sm btn-line" :disabled="!students.length" @click="downloadCsv">Download CSV</button>
    </AdminScope>

    <p v-if="!cohortId" class="card p-8 text-center text-sm text-ink/55">Pick a class above.</p>
    <HubState v-else skeleton="list" :status="status" :error="error" :rows="5" @retry="load">
      <p v-if="setupOff" class="card p-8 text-center text-sm text-ink/55">Video lessons are not switched on yet. Run the setup check under Settings and health checks first.</p>
      <p v-else-if="!students.length" class="card p-8 text-center text-sm text-ink/55">Nobody is in this class yet.</p>
      <p v-else-if="!items.length" class="card p-8 text-center text-sm text-ink/55">{{ students.length }} in {{ data?.cohort }}. No lessons or assignments yet: add them in Weekly plan &amp; sessions.</p>
      <template v-else>
        <div class="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          <div v-for="[n, l, c] in [[students.length, `students in ${data.cohort}`, ''], [items.length, 'lessons and assignments', ''], [`${avg}%`, 'average completed', ''], [behind.length, 'behind (something overdue)', behind.length ? 'text-red-700' : 'text-deep'], [waiting, 'waiting for you to mark', '']]" :key="l" class="card p-5">
            <p class="text-3xl font-semibold tabular-nums" :class="c">{{ n }}</p><p class="mt-1 text-xs text-ink/55">{{ l }}</p>
          </div>
        </div>
        <div class="mb-3 flex flex-wrap items-center gap-3 text-xs text-ink/55">
          <span v-for="[t, c, l] in LEGEND" :key="l" class="flex items-center gap-1.5"><span class="grid h-6 min-w-8 place-items-center rounded-md px-1 text-[11px] font-semibold" :class="c">{{ t }}</span>{{ l }}</span>
        </div>
        <div class="card overflow-x-auto p-0">
          <table class="w-full text-left text-sm">
            <thead><tr class="border-b border-ink/[.06]">
              <th class="lbl px-3 py-3 font-normal">#</th><th class="lbl px-3 py-3 font-normal">Student</th><th class="lbl px-3 py-3 font-normal">Done</th>
              <th v-for="it in items" :key="it.id" class="lbl max-w-28 truncate px-2 py-3 font-normal" :title="it.title + (it.due_at ? ` (due ${fmtDate(it.due_at)})` : '')">W{{ wk(it.week_number) }}: {{ it.title }}</th>
            </tr></thead>
            <tbody>
              <tr v-for="(s, i) in students" :key="s.email" class="border-b border-ink/[.04] last:border-0">
                <td class="px-3 py-2 text-ink/45">{{ i + 1 }}</td>
                <td class="whitespace-nowrap px-3 py-2"><span class="block font-medium">{{ s.name }}</span><span class="block text-xs text-ink/50">{{ s.email }}</span></td>
                <td class="whitespace-nowrap px-3 py-2"><b :class="s.overdue && 'text-red-700'">{{ s.done }}/{{ items.length }}</b><span v-if="s.overdue" class="block text-xs text-red-700">{{ s.overdue }} overdue</span></td>
                <td v-for="(c, k) in s.cells" :key="k" class="px-2 py-2 text-center">
                  <button v-if="c" class="grid h-7 min-w-10 place-items-center rounded-md px-1 text-[11px] font-semibold transition hover:ring-2 hover:ring-ink/20" :class="cellOf(c, items[k])[1]" @click="openSub(c.id)">{{ cellOf(c, items[k])[0] }}</button>
                  <span v-else class="grid h-7 min-w-10 place-items-center rounded-md text-[11px] font-semibold" :class="cellOf(c, items[k])[1]">{{ cellOf(c, items[k])[0] }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </HubState>

    <HubModal v-model="show" wide>
      <p v-if="detailErr" class="text-sm text-red-700">{{ detailErr }}</p>
      <HubSkeleton v-else-if="!detail" variant="form" :rows="3" />
      <div v-else class="grid gap-4">
        <div>
          <h2 class="text-xl font-semibold tracking-tight">{{ fullName(detail) }}</h2>
          <p class="text-sm text-ink/55">{{ detail.title }} · {{ detail.email }}</p>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <span class="chip">{{ detail.status === 'approved' ? 'Complete' : detail.status === 'needs_revision' ? 'Sent back' : 'Waiting for you' }}</span>
            <span v-if="detail.is_late" class="chip bg-sand">Handed in late</span>
            <span v-if="detail.score != null" class="chip">{{ detail.score }}% on the questions</span>
            <span v-if="detail.auto_marked" class="chip">Marked by the hub</span>
            <span v-if="detail.attempts > 1" class="chip">{{ detail.attempts }} attempts</span>
          </div>
        </div>
        <section>
          <p class="lbl">Summary ({{ (summary.match(/\S+/g) || []).length }} words)</p>
          <p class="mt-1 whitespace-pre-wrap rounded-2xl bg-paper p-4 text-sm leading-relaxed">{{ summary || 'No summary saved (this was not a video lesson).' }}</p>
        </section>
        <p v-if="detail.content" class="whitespace-pre-wrap rounded-2xl bg-paper p-4 text-sm leading-relaxed">{{ detail.content }}</p>
        <a v-if="detail.file_url" :href="detail.file_url" target="_blank" rel="noopener" class="btn btn-sm btn-line w-fit">View uploaded file ↗</a>
        <HubVersions :versions="detail.versions" />
        <div v-for="(q, i) in qs" :key="q.id" class="rounded-2xl bg-paper p-4 text-sm">
          <p class="font-semibold">{{ i + 1 }}. {{ q.text }}</p>
          <p v-if="q.type === 'choice'" class="mt-1">Their answer: <b>{{ q.options?.[ans[q.id]] ?? '(none)' }}</b>
            <span :class="ans[q.id] === q.correct ? 'text-deep' : 'text-red-700'">{{ ans[q.id] === q.correct ? ' ✓ correct' : ` ✗ the right answer is ${q.options?.[q.correct]}` }}</span></p>
          <p v-else class="mt-1 whitespace-pre-wrap">{{ ans[q.id] || '(none)' }}</p>
        </div>
        <section v-if="detail.reviews?.some(r => r.comment)">
          <p class="lbl">Feedback so far</p>
          <p v-for="(r, i) in detail.reviews.filter(r => r.comment)" :key="i" class="mt-1 text-sm"><b>{{ r.first_name }}:</b> {{ r.comment }}</p>
        </section>
        <label class="fld max-w-xs">{{ isLesson ? 'Written answer: mark out of 5' : 'Mark out of 10' }}
          <select v-model="mark"><option value="">{{ isLesson ? 'Not marked yet' : 'Choose a mark' }}</option><option v-for="n in outOf + 1" :key="n" :value="String(n - 1)">{{ n - 1 }} out of {{ outOf }}</option></select>
          <small class="font-normal text-ink/45">{{ isLesson ? 'Counts on the Club leaderboard (up to 5 points). The multiple choice is marked by the hub.' : 'Needed to approve.' }}</small></label>
        <label class="fld">Your feedback<textarea v-model="comment" rows="3" placeholder="What should they fix or add? They will see this." /></label>
        <div class="flex flex-wrap items-center gap-2">
          <button class="btn btn-sm btn-ink" :disabled="busy" @click="decide('approved')">{{ detail.status === 'approved' ? 'Keep it approved' : 'Approve' }}</button>
          <button class="btn btn-sm btn-line" :disabled="busy" @click="decide('needs_revision')">Send back with feedback</button>
          <p v-if="note" class="text-sm text-red-700">{{ note }}</p>
        </div>
      </div>
    </HubModal>
  </div>
</template>
