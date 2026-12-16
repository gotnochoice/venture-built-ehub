<script setup lang="ts">
// Admin: everyone in a chapter. Filter, export, tick people and move them between Community, Club and Cohort, and see who withdrew.
const toast = useToast()
const { chapterId, cohorts } = useAdminScope()
const PATH: Record<string, string> = { investor: 'Investor', mentor: 'Mentor', community_member: 'Community', member: 'Community', club_member: 'Club', cohort_member: 'Cohort', chapter_admin: 'Admin', super_admin: 'Super admin' }
const isAdmin = (r: string) => r === 'chapter_admin' || r === 'super_admin'

const rows = ref<any[]>([]); const status = ref('idle'); const error = ref('')
const search = ref(''); const department = ref(''); const pathway = ref('')
const picked = ref(new Set<string>())
async function load() {
  if (!chapterId.value) { rows.value = []; status.value = 'ready'; return }
  status.value = 'loading'; picked.value = new Set()
  try {
    rows.value = (await api('members', { query: { chapterId: chapterId.value, search: search.value.trim() || undefined, department: department.value.trim() || undefined } })).data ?? []
    status.value = 'ready'; error.value = ''
  } catch (e: any) { error.value = e.message; status.value = 'error' }
  loadWithdrawn()
}
watch(chapterId, load, { immediate: true })

const shown = computed(() => !pathway.value ? rows.value : pathway.value === 'admin' ? rows.value.filter(m => isAdmin(m.role))
  : rows.value.filter(m => m.role === pathway.value || (pathway.value === 'community_member' && m.role === 'member')))
const countOf = (...r: string[]) => shown.value.filter(m => r.includes(m.role)).length

// Picking and moving.
const pickable = computed(() => shown.value.filter(m => !isAdmin(m.role)))
const allPicked = computed(() => !!pickable.value.length && pickable.value.every(m => picked.value.has(m.id)))
function toggle(id: string) { const s = new Set(picked.value); s.has(id) ? s.delete(id) : s.add(id); picked.value = s }
function toggleAll() { picked.value = allPicked.value ? new Set() : new Set(pickable.value.map(m => m.id)) }
watch(pathway, () => { picked.value = new Set() })
const move = reactive({ to: 'club', cohortId: '', note: '' }); const moving = ref(false)
const programs = computed(() => cohorts.value.filter(c => c.kind !== 'club_track'))
watch(programs, p => { if (!p.some(c => c.id === move.cohortId)) move.cohortId = p[0]?.id ?? '' }, { immediate: true })
async function doMove() {
  const n = picked.value.size; if (!n) return
  if (move.to === 'cohort' && !move.cohortId) return toast('Pick which Cohort to move them into.')
  const label = ({ club: 'the Club', cohort: 'the Cohort', community: 'Community' } as Record<string, string>)[move.to]
  if (!confirm(`Move ${n} member${n === 1 ? '' : 's'} to ${label}?${move.to === 'community' ? '\nThey will lose access to Club and Cohort content.' : ''}`)) return
  moving.value = true
  try {
    const r = await api('members', { method: 'POST', body: { action: 'move', userIds: [...picked.value], to: move.to, cohortId: move.to === 'cohort' ? move.cohortId : undefined, note: move.note.trim() || undefined } })
    const sk = r.skipped ?? []
    toast(`Moved ${r.moved?.length ?? 0} to ${label}.` + (sk.length ? ` Skipped ${sk.length}: ${[...new Set(sk.map((s: any) => s.reason))].join(', ')}.` : ''))
    move.note = ''; await load()
  } catch (e: any) { toast(e.message) } finally { moving.value = false }
}

function csv() {
  if (!shown.value.length) return
  const q = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const lines = [['First Name', 'Last Name', 'Email', 'Department', 'Level', 'Pathway', 'Joined'], ...shown.value.map(m => [m.first_name, m.last_name, m.email, m.department, m.year_level, PATH[m.role] ?? m.role, m.created_at?.slice(0, 10)])]
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv' })); a.download = `members-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(a.href)
}

// One-off: move everyone still in the Community into the Club. The API works in batches, so we repeat until none are left.
const merging = ref(''); const mergeMsg = ref<{ ok: boolean; text: string } | null>(null)
const NOT_ON = 'The move is not switched on yet. Open the classic admin (/admin-classic), Home, Setup check, "Fix it for me", then try again.'
const mergeCall = (dryRun: boolean): Promise<any> => api('members', { method: 'POST', body: { action: 'merge-community', chapterId: chapterId.value, dryRun } })
async function countMerge() {
  mergeMsg.value = null; merging.value = 'count'
  try {
    const r = await mergeCall(true)
    mergeMsg.value = r.ready ? { ok: true, text: `${r.remaining} Community member${r.remaining === 1 ? '' : 's'} would move into the Club. Suspended accounts and admins are never moved.` } : { ok: false, text: NOT_ON }
  } catch (e: any) { mergeMsg.value = { ok: false, text: e.message || 'Could not count them.' } } finally { merging.value = '' }
}
async function doMerge() {
  mergeMsg.value = null; let total = 0
  try { const r = await mergeCall(true); if (!r.ready) { mergeMsg.value = { ok: false, text: NOT_ON }; return } total = r.remaining }
  catch (e: any) { mergeMsg.value = { ok: false, text: e.message || 'Could not check.' }; return }
  if (!total) { mergeMsg.value = { ok: true, text: 'Nobody is left in the Community. Everyone is already in the Club.' }; return }
  if (!confirm(`Move ${total} Community member${total === 1 ? '' : 's'} into the Club?\n\nHave you sent the announcement email first?\n\nTheir profiles, connections and messages are kept. They can still be moved back (the undo script is database/one-off/undo_community_merge.sql).`)) return
  let moved = 0; merging.value = `Moving... 0 of ${total}`
  try {
    for (let guard = 0; guard < 60; guard++) {
      const r = await mergeCall(false); moved += r.moved || 0; merging.value = `Moving... ${moved} of ${total}`
      if (!r.remaining || !r.moved) break
    }
    mergeMsg.value = { ok: true, text: `Moved ${moved} member${moved === 1 ? '' : 's'} into the Club. They will see it the next time they open the hub.` }
    await load()
  } catch (e: any) { mergeMsg.value = { ok: false, text: `${e.message || 'Something went wrong.'} (${moved} moved before it stopped. It is safe to press the button again.)` } }
  finally { merging.value = '' }
}

// Withdrawn members: who left the Club or a Cohort, when, and who did it.
const gone = ref<any[]>([]); const tracked = ref(true); const goneBy = ref(''); const adding = ref('')
async function loadWithdrawn() {
  if (!chapterId.value) { gone.value = []; return }
  try { const r = await api('members', { query: { chapterId: chapterId.value, withdrawn: 1 } }); gone.value = r.data ?? []; tracked.value = r.tracked !== false } catch { gone.value = [] }
}
const goneShown = computed(() => gone.value.filter(r => !goneBy.value || r.by === goneBy.value))
async function addBack(r: any) {
  if (!confirm(`Add ${r.firstName} ${r.lastName} back to ${r.cohortName}?`)) return
  adding.value = r.membershipId
  try { await api('memberships', { method: 'POST', body: { cohortId: r.cohortId, userId: r.userId } }); toast(`${r.firstName} is back in ${r.cohortName}.`); await load() }
  catch (e: any) { toast(e.message) } finally { adding.value = '' }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="All members" lede="Everyone in this chapter. Tick people and move them between Community, Club and Cohort." />
    <AdminScope :cohort="false">
      <form class="flex flex-wrap items-end gap-2" @submit.prevent="load">
        <label class="fld w-48">Search<input v-model="search" placeholder="Name or email"></label>
        <label class="fld w-44">Department<input v-model="department" placeholder="e.g. Mathematics"></label>
        <button class="btn btn-sm btn-line">Filter</button>
      </form>
      <label class="fld w-36">Pathway<select v-model="pathway"><option value="">Everyone</option><option value="community_member">Community</option><option value="club_member">Club</option><option value="cohort_member">Cohort</option><option value="admin">Admins</option></select></label>
      <button class="btn btn-sm btn-ink" :disabled="!shown.length" @click="csv">Export CSV</button>
    </AdminScope>

    <section class="card mb-4 flex flex-wrap items-center gap-3 p-4">
      <div class="min-w-0 flex-[1_1_320px]"><b>The Club is now the one open track.</b>
        <p class="text-sm text-ink/55">Move everyone who is still in the Community into the Club in one go. Their profiles, connections and messages are kept. Nobody is locked out: on their dashboard they see a short "Finish your setup" card (profile plus a few taps) and fill it in when they are ready. They start hidden on the Club leaderboard until they choose to join it.</p></div>
      <button class="btn btn-sm btn-line" :disabled="!chapterId || !!merging" @click="countMerge">Count them</button>
      <button class="btn btn-sm btn-ink" :disabled="!chapterId || !!merging" @click="doMerge">{{ merging.startsWith('Moving') ? merging : 'Move Community into the Club' }}</button>
      <p v-if="mergeMsg" class="w-full text-sm" :class="mergeMsg.ok ? 'text-deep' : 'text-red-700'">{{ mergeMsg.text }}</p>
    </section>

    <div v-if="picked.size" class="card mb-4 flex flex-wrap items-end gap-3 p-4">
      <b class="pb-2">{{ picked.size }} selected</b>
      <label class="fld w-36">Move to<select v-model="move.to"><option value="club">Club</option><option value="cohort">Cohort</option><option value="community">Community</option></select></label>
      <label v-if="move.to === 'cohort'" class="fld min-w-48">Which Cohort<select v-model="move.cohortId"><option v-if="!programs.length" value="">No Cohorts yet</option><option v-for="c in programs" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
      <label class="fld min-w-56 flex-1">Reason (optional)<input v-model="move.note" maxlength="300" placeholder="Only admins see this"></label>
      <button class="btn btn-sm btn-ink" :disabled="moving" @click="doMove">{{ moving ? 'Moving…' : 'Move' }}</button>
    </div>

    <HubState skeleton="list" :status="status" :error="error" :rows="6" @retry="load">
      <p class="mb-3 text-sm text-ink/55"><b>{{ shown.length }}</b> shown · Cohort <b>{{ countOf('cohort_member') }}</b> · Club <b>{{ countOf('club_member') }}</b> · Community <b>{{ countOf('community_member', 'member') }}</b></p>
      <AdminTable :rows="shown" empty="No members found."
        :columns="[{ key: 'pick', label: '', class: 'w-8' }, { key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'department', label: 'Department' }, { key: 'year_level', label: 'Level' }, { key: 'role', label: 'Pathway' }, { key: 'created_at', label: 'Joined' }]">
        <template #tools><label class="flex items-center gap-2 text-sm"><input type="checkbox" :checked="allPicked" @change="toggleAll"> Select everyone shown</label></template>
        <template #cell-pick="{ row }"><input v-if="!isAdmin(row.role)" type="checkbox" :checked="picked.has(row.id)" :aria-label="`Select ${fullName(row)}`" @change="toggle(row.id)"></template>
        <template #cell-name="{ row }"><NuxtLink :to="`/members/${row.id}`" class="font-medium hover:underline">{{ fullName(row) }}</NuxtLink></template>
        <template #cell-role="{ row }"><span class="chip">{{ PATH[row.role] ?? row.role }}</span></template>
        <template #cell-created_at="{ row }">{{ row.created_at ? fmtDate(row.created_at) : '—' }}</template>
      </AdminTable>
    </HubState>

    <section class="mt-8">
      <div class="mb-3 flex flex-wrap items-end gap-3">
        <div class="min-w-0 flex-1"><h2 class="text-lg font-semibold">Withdrawn members</h2>
          <p class="text-sm text-ink/55">Everyone who left the Club or a Cohort, when, and who did it. Their history is kept, and you can add them back.</p></div>
        <label class="fld w-48">Show<select v-model="goneBy"><option value="">Everyone</option><option value="self">Left by themselves</option><option value="admin">Moved by an admin</option><option value="unknown">Not recorded</option></select></label>
      </div>
      <p v-if="!tracked" class="mb-3 rounded-2xl bg-coral/25 p-4 text-sm">Who withdrew is not being recorded yet. Run withdrawn_v1.sql in Supabase.</p>
      <AdminTable :rows="goneShown" row-key="membershipId" empty="Nobody has withdrawn." :search="r => `${r.firstName} ${r.lastName} ${r.email}`"
        :columns="[{ key: 'name', label: 'Name' }, { key: 'cohortName', label: 'Left' }, { key: 'withdrawnAt', label: 'When' }, { key: 'by', label: 'By' }, { key: 'note', label: 'Reason' }, { key: 'act', label: '' }]">
        <template #cell-name="{ row }">{{ row.firstName }} {{ row.lastName }}<small class="block text-ink/50">{{ row.email }}</small></template>
        <template #cell-withdrawnAt="{ row }">{{ row.withdrawnAt ? fmtDate(row.withdrawnAt) : '' }}</template>
        <template #cell-by="{ row }">{{ row.by === 'self' ? 'Themselves' : row.by === 'admin' ? `Admin${row.byName ? ': ' + row.byName : ''}` : 'Not recorded' }}</template>
        <template #cell-act="{ row }">
          <button v-if="row.canAddBack" class="btn btn-sm btn-line" :disabled="adding === row.membershipId" @click="addBack(row)">Add back</button>
          <span v-else class="text-ink/45">In a cohort</span>
        </template>
      </AdminTable>
    </section>
  </div>
</template>
