<script setup lang="ts">
// Admin: pick who to reach with filters, then copy their emails or download the list. Admins are never included.
const toast = useToast()
const { chapterId, cohorts } = useAdminScope()
const GROUP: Record<string, string> = { community_member: 'Community', member: 'Community', club_member: 'Club', cohort_member: 'Cohort' }
const CHUNK = 90

const blank = () => ({ pathway: '', cohortId: '', activity: '', department: '', yearLevel: '', school: '', verified: '', joinedFrom: '', joinedTo: '', search: '', includeSuspended: false })
const f = reactive(blank())
watch(chapterId, () => { f.cohortId = ''; rows.value = []; status.value = 'idle' })

const rows = ref<any[]>([]); const status = ref<'idle' | 'loading' | 'ready' | 'error'>('idle'); const error = ref(''); const activityOff = ref(false)
async function load() {
  if (!chapterId.value) return toast('Pick a chapter first.')
  status.value = 'loading'
  const query: Record<string, any> = { chapterId: chapterId.value, emails: 1 }
  for (const [k, v] of Object.entries(f)) if (k !== 'includeSuspended' && String(v).trim()) query[k] = String(v).trim()
  if (f.includeSuspended) query.includeSuspended = 1
  try {
    const r = await api('members', { query })
    rows.value = r.data ?? []; activityOff.value = r.activityKnown === false && !!f.activity; status.value = 'ready'; error.value = ''
  } catch (e: any) { rows.value = []; error.value = e.message || 'Could not load the list.'; status.value = 'error' }
}

const day = (x?: string) => x ? new Date(x).toISOString().slice(0, 10) : ''
async function copy(text: string, msg: string) {
  try { await navigator.clipboard.writeText(text); toast(msg) } catch { window.prompt('Copy these', text) }
}
const copyEmails = () => copy(rows.value.map(r => r.email).join(', '), `Copied ${rows.value.length} emails`)
const copyNames = () => copy(rows.value.map(r => `${r.firstName} ${r.lastName} <${r.email}>`).join(', '), `Copied ${rows.value.length} names and emails`)
const chunks = computed(() => rows.value.length > CHUNK ? Math.ceil(rows.value.length / CHUNK) : 0)
const copyChunk = (i: number) => copy(rows.value.slice(i * CHUNK, (i + 1) * CHUNK).map(r => r.email).join(', '), `Copied group ${i + 1} of ${chunks.value}`)
function csv() {
  const q = (c: any) => `"${String(c ?? '').replace(/"/g, '""')}"`
  const lines = [['First Name', 'Last Name', 'Email', 'Group', 'Department', 'Level', 'School', 'Joined', 'Last active'],
    ...rows.value.map(r => [r.firstName, r.lastName, r.email, GROUP[r.role] ?? r.role, r.department, r.yearLevel, r.school, day(r.joined), day(r.lastSeen)])]
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv' })); a.download = `email-list-${day(new Date().toISOString())}.csv`; a.click(); URL.revokeObjectURL(a.href)
}
const shown = computed(() => rows.value.slice(0, 500).map((r, i) => ({ ...r, n: i + 1, key: r.id ?? r.email })))
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Email list" lede="Pick who you want to reach, then copy their emails or download the list. Admins are never included." />
    <AdminScope :cohort="false" />

    <form class="card mb-4 grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4" @submit.prevent="load">
      <label class="fld">Group<select v-model="f.pathway"><option value="">Everyone</option><option value="community_member">Community</option><option value="club_member">Club</option><option value="cohort_member">Cohort</option></select></label>
      <label class="fld">Which cohort<select v-model="f.cohortId"><option value="">Any</option><option v-for="c in cohorts" :key="c.id" :value="c.id">{{ c.name }}{{ c.kind === 'club_track' ? ' (Club)' : '' }}</option></select></label>
      <label class="fld">Last active<select v-model="f.activity"><option value="">Any time</option><option value="active7">In the last 7 days</option><option value="active30">In the last 30 days</option><option value="quiet30">Not in 30 days</option><option value="never">Never opened the Hub</option></select></label>
      <label class="fld">Email confirmed<select v-model="f.verified"><option value="">Any</option><option value="yes">Yes</option><option value="no">Not yet</option></select></label>
      <label class="fld">Department<input v-model="f.department" placeholder="e.g. Mathematics"></label>
      <label class="fld">Level<select v-model="f.yearLevel"><option value="">Any</option><option v-for="l in ['100l', '200l', '300l', '400l', '500l', 'graduate']" :key="l">{{ l }}</option></select></label>
      <label class="fld">School<input v-model="f.school" placeholder="e.g. UNILAG"></label>
      <label class="fld">Name or email contains<input v-model="f.search" placeholder="Optional"></label>
      <label class="fld">Joined from<input v-model="f.joinedFrom" type="date"></label>
      <label class="fld">Joined to<input v-model="f.joinedTo" type="date"></label>
      <label class="flex items-center gap-2 self-end pb-2 text-sm"><input v-model="f.includeSuspended" type="checkbox"> Include suspended</label>
      <div class="flex items-end gap-2">
        <button class="btn btn-sm btn-ink" :disabled="status === 'loading' || !chapterId">{{ status === 'loading' ? 'Loading…' : 'Show list' }}</button>
        <button type="button" class="btn btn-sm btn-line" @click="Object.assign(f, blank())">Clear</button>
      </div>
    </form>

    <p v-if="status === 'idle'" class="card p-8 text-center text-sm text-ink/55">Choose your filters and press <b>Show list</b>.</p>
    <HubState v-else skeleton="list" :status="status" :error="error" :rows="6" :empty="!rows.length" empty-text="Nobody matches these filters." @retry="load">
      <p v-if="activityOff" class="mb-3 rounded-2xl bg-coral/25 p-4 text-sm">The "last active" filter is not switched on yet. Run Home &gt; Setup check &gt; "Fix it for me", then try again.</p>
      <div class="card mb-3 flex flex-wrap items-center gap-2 p-4">
        <b class="mr-auto">{{ rows.length }} {{ rows.length === 1 ? 'person' : 'people' }}</b>
        <button class="btn btn-sm btn-ink" @click="copyEmails">Copy emails</button>
        <button class="btn btn-sm btn-line" @click="copyNames">Copy names and emails</button>
        <button class="btn btn-sm btn-line" @click="csv">Download CSV</button>
      </div>
      <p class="mb-3 text-sm text-ink/55">Tip: paste the emails into the <b>Bcc</b> box so people cannot see each other. Gmail allows about 500 a day, so send a big list in groups.</p>
      <div v-if="chunks" class="mb-4">
        <p class="lbl mb-2">Copy in groups of {{ CHUNK }}</p>
        <div class="flex flex-wrap gap-2"><button v-for="i in chunks" :key="i" class="btn btn-sm btn-line" @click="copyChunk(i - 1)">{{ (i - 1) * CHUNK + 1 }}–{{ Math.min(i * CHUNK, rows.length) }}</button></div>
      </div>
      <AdminTable :rows="shown" row-key="key"
        :columns="[{ key: 'n', label: '#' }, { key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'role', label: 'Group' }, { key: 'department', label: 'Department' }, { key: 'yearLevel', label: 'Level' }, { key: 'school', label: 'School' }, { key: 'joined', label: 'Joined' }, { key: 'lastSeen', label: 'Last active' }]">
        <template #cell-name="{ row }">{{ row.firstName }} {{ row.lastName }}</template>
        <template #cell-role="{ row }">{{ GROUP[row.role] ?? row.role }}</template>
        <template #cell-joined="{ row }">{{ day(row.joined) || '—' }}</template>
        <template #cell-lastSeen="{ row }">{{ day(row.lastSeen) || '—' }}</template>
      </AdminTable>
      <p v-if="rows.length > 500" class="mt-2 text-sm text-ink/50">Showing the first 500. Copy and Download include all {{ rows.length }}.</p>
    </HubState>
  </div>
</template>
