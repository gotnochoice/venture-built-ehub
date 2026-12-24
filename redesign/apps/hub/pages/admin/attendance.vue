<script setup lang="ts">
// Admin: who came to each session of a cohort and how often each member attends. Open or close check-in, mark people by hand, download a CSV.
const toast = useToast()
const { cohortId } = useAdminScope()
const tab = ref<'sessions' | 'members'>('sessions')

const open = ref('')
const data = ref<any>(null); const status = ref('idle'); const error = ref(''); const busy = ref('')
async function load() {
  if (!cohortId.value) { data.value = null; status.value = 'ready'; return }
  if (!data.value) status.value = 'loading'
  try {
    // The API lists sessions newest first; show them in course order, Week 1 at the top.
    const d = (await api('attendance', { query: { cohortId: cohortId.value, summary: 1 } })).data
    d?.sessions?.sort((a: any, b: any) => +new Date(a.starts_at) - +new Date(b.starts_at))
    data.value = d; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch(cohortId, () => { data.value = null; open.value = ''; load() }, { immediate: true })

const rate = (p: any) => p.held ? Math.round(p.attended / p.held * 100) : null
const rateClass = (n: number | null) => n === null ? '' : n >= 75 ? 'text-deep' : n >= 40 ? 'text-amber-700' : 'text-red-700'
// Lowest attendance first, so it is easy to see who needs a nudge.
const people = computed(() => [...(data.value?.people ?? [])].sort((a, b) => (a.held ? a.attended / a.held : 0) - (b.held ? b.attended / b.held : 0)))
const lagos = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

async function gate(s: any) {
  busy.value = `g-${s.id}`
  try { await api('attendance', { method: 'POST', body: { action: s.open_until ? 'close' : 'open', sessionId: s.id, minutes: 120 } }); toast(s.open_until ? 'Check-in closed' : 'Check-in open for 2 hours'); await load() }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}

// One session's roster: who was there and who was not.
const roster = ref<{ present: any[]; absent: any[] } | null>(null); const rosterErr = ref('')
async function loadRoster(id: string) {
  try { const r: any = await api('attendance', { query: { sessionId: id, roster: 1 } }); roster.value = { present: r.data ?? [], absent: r.absent ?? [] }; rosterErr.value = '' }
  catch (e: any) { rosterErr.value = e.message }
}
function toggle(id: string) {
  if (open.value === id) { open.value = ''; return }
  open.value = id; roster.value = null; rosterErr.value = ''; loadRoster(id)
}
async function mark(sessionId: string, u: any, present: boolean) {
  busy.value = `m-${u.id}`
  try { await api('attendance', { method: 'POST', body: { action: 'mark', sessionId, userId: u.id, present } }); await Promise.all([load(), loadRoster(sessionId)]) }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}

function downloadCsv() {
  const d = data.value; if (!d) return
  const q = (v: any) => v === 'TRUE' || v === 'FALSE' ? v : '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'   // bare TRUE/FALSE so spreadsheets read them as true/false
  // One column per session already held, oldest first: TRUE if they attended, FALSE if not.
  const cols = [...(d.sessions || [])].filter((x: any) => x.held).sort((a: any, b: any) => +new Date(a.starts_at) - +new Date(b.starts_at))
  const head = ['Member', 'Email', 'Attended', 'Sessions held', 'Rate', ...cols.map((x: any) => `${x.week_number ? `W${x.week_number} ` : ''}${x.title} (${fmtDate(x.starts_at)})`)]
  const rows = d.people.map((p: any) => { const at = new Set(p.present || []); return [p.name, p.email, p.attended, p.held, p.held ? rate(p) + '%' : '', ...cols.map((x: any) => at.has(x.id) ? 'TRUE' : 'FALSE')] })
  const csv = [head, ...rows].map(r => r.map(q).join(',')).join('\n')
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `attendance-${(d.cohort || 'cohort').replace(/\W+/g, '-')}.csv`; a.click(); URL.revokeObjectURL(a.href)
}

// Full-screen check-in QR to put on a projector. The code inside changes every 90 seconds, so it only works when scanned from the screen.
// Drawn in the browser with the classic admin's qrcode.js (global `qrcode`), no outside website.
useHead({ script: [{ src: '/admin-classic/qrcode.js', defer: true }] })
const qr = ref<{ id: string; title: string; svg: string; err: string } | null>(null); let qrTimer: any = 0
function qrSvg(text: string) {
  const make = (window as any).qrcode; if (typeof make !== 'function') return ''
  const q = make(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 8, margin: 2, scalable: true })
}
async function qrTick() {
  const cur = qr.value; if (!cur) return
  try {
    const d: any = (await api('attendance', { query: { sessionId: cur.id, code: 1 } })).data
    if (qr.value !== cur) return
    cur.svg = qrSvg(`${location.origin}/?checkin=${encodeURIComponent(cur.id)}&k=${encodeURIComponent(d.code)}`) || '<p>The QR could not be drawn.</p>'; cur.err = ''
    qrTimer = setTimeout(qrTick, Math.max(5000, Math.min(d.refreshInMs - 5000, 60000)))
  } catch (e: any) { if (qr.value === cur) { cur.err = e.message || 'Could not load the code.'; qrTimer = setTimeout(qrTick, 15000) } }
}
function showQr(s: any) { closeQr(); qr.value = reactive({ id: s.id, title: s.title, svg: '', err: '' }); qrTick() }
function closeQr() { clearTimeout(qrTimer); qr.value = null }
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && qr.value) closeQr() }
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => { document.removeEventListener('keydown', onKey); clearTimeout(qrTimer) })
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Attendance" lede="Who came to each session, and how often each member attends. Check-in opens by itself an hour before a session and closes an hour after it ends. Use Open check-in to open it by hand for 2 hours." />
    <AdminScope>
      <div class="tabs" role="tablist">
        <button class="tab" role="tab" :aria-selected="tab === 'sessions'" @click="tab = 'sessions'">By session</button>
        <button class="tab" role="tab" :aria-selected="tab === 'members'" @click="tab = 'members'">By member</button>
      </div>
      <button class="btn btn-sm btn-line" :disabled="!data" @click="downloadCsv">Download CSV</button>
    </AdminScope>

    <p v-if="!cohortId" class="card p-8 text-center text-sm text-ink/55">Create or pick a cohort first.</p>
    <HubState v-else skeleton="list" :status="status" :error="error" :rows="4" @retry="load">
      <template v-if="data">
        <p class="mb-3 text-sm text-ink/55">{{ data.members }} member{{ data.members === 1 ? '' : 's' }}, {{ data.held }} session{{ data.held === 1 ? '' : 's' }} held so far.</p>

        <div v-if="tab === 'sessions'" class="grid gap-3">
          <p v-if="!data.sessions.length" class="card p-8 text-center text-sm text-ink/55">No sessions in this cohort yet. Add them under Weekly plan &amp; sessions.</p>
          <article v-for="s in data.sessions" :key="s.id" class="card p-5">
            <div class="flex flex-wrap items-center gap-3">
              <div class="min-w-0 flex-1">
                <h2 class="font-semibold">{{ s.title }}</h2>
                <p class="text-sm text-ink/55">{{ lagos(s.starts_at) }}<template v-if="s.week_number"> · {{ s.week_number === 99 ? 'Final' : `Week ${s.week_number}` }}</template><template v-if="!s.held"> · not held yet</template></p>
                <p v-if="s.open_until" class="text-sm font-medium text-deep">Check-in open by hand until {{ lagos(s.open_until) }}</p>
              </div>
              <span class="chip"><b class="mr-1">{{ s.present }}</b> of {{ data.members }} there</span>
              <button class="btn btn-sm btn-ink" @click="showQr(s)">Check-in QR</button>
              <button class="btn btn-sm btn-line" :disabled="busy === `g-${s.id}`" @click="gate(s)">{{ s.open_until ? 'Close check-in' : 'Open check-in' }}</button>
              <button class="btn btn-sm btn-line" @click="toggle(s.id)">{{ open === s.id ? 'Hide' : 'Details' }}</button>
            </div>
            <div v-if="open === s.id" class="mt-4 rounded-2xl bg-paper p-4 text-sm">
              <p v-if="rosterErr" class="text-red-700">{{ rosterErr }}</p>
              <p v-else-if="!roster" class="text-ink/50">Loading…</p>
              <template v-else>
                <p class="lbl">Present ({{ roster.present.length }})</p>
                <div class="mt-2 flex flex-wrap gap-2">
                  <span v-for="u in roster.present" :key="u.id" class="chip bg-white">{{ fullName(u) }}
                    <button class="ml-1 font-semibold text-red-700" :disabled="busy === `m-${u.id}`" @click="mark(s.id, u, false)">Undo</button></span>
                  <span v-if="!roster.present.length" class="text-ink/50">Nobody yet.</span>
                </div>
                <p class="lbl mt-4">Not there ({{ roster.absent.length }})</p>
                <div class="mt-2 flex flex-wrap gap-2">
                  <span v-for="u in roster.absent" :key="u.id" class="chip bg-white">{{ fullName(u) }}
                    <button class="ml-1 font-semibold text-deep" :disabled="busy === `m-${u.id}`" @click="mark(s.id, u, true)">Mark present</button></span>
                  <span v-if="!roster.absent.length" class="text-ink/50">Everyone was there.</span>
                </div>
              </template>
            </div>
          </article>
        </div>

        <template v-else>
          <AdminTable :rows="people" row-key="email" :columns="[{ key: 'n', label: '#', class: 'w-10' }, { key: 'name', label: 'Member' }, { key: 'attended', label: 'Attended' }, { key: 'rate', label: 'Rate' }]"
            :search="p => `${p.name} ${p.email}`" empty="No members in this cohort yet.">
            <template #cell-n="{ row }"><span class="tabular-nums text-ink/45">{{ people.indexOf(row) + 1 }}</span></template>
            <template #cell-name="{ row }"><span class="block font-medium">{{ row.name }}</span><span class="block text-xs text-ink/50">{{ row.email }}</span></template>
            <template #cell-attended="{ row }">{{ row.attended }} of {{ row.held }}</template>
            <template #cell-rate="{ row }"><b :class="rateClass(rate(row))">{{ rate(row) === null ? '' : rate(row) + '%' }}</b></template>
          </AdminTable>
          <p class="mt-2 text-xs text-ink/50">Lowest attendance first, so you can see who needs a nudge.</p>
        </template>
      </template>
    </HubState>

    <Teleport to="body">
      <div v-if="qr" class="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white p-6 text-center text-[#0a0a0a]" role="dialog" aria-modal="true">
        <button class="absolute right-5 top-4 text-3xl" aria-label="Close" @click="closeQr">&times;</button>
        <p class="mb-1.5 text-[26px] font-extrabold">{{ qr.title || 'Check in' }}</p>
        <p class="mb-4 text-lg">Scan to check in</p>
        <div class="size-[min(70vh,86vw)]">
          <p v-if="qr.err" class="text-red-700">{{ qr.err }}</p>
          <div v-else-if="qr.svg" class="size-full" v-html="qr.svg" />
          <p v-else>Loading the code...</p>
        </div>
        <p class="mt-4 max-w-[90vw] text-[15px] text-[#555]">The code changes every minute or so, so it only works when scanned from this screen.</p>
      </div>
    </Teleport>
  </div>
</template>
