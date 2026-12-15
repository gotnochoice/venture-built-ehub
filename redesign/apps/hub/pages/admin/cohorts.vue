<script setup lang="ts">
// Admin: a chapter's cohorts. Create one, set its status and start date, clone the curriculum, delete it, and keep its email list.
const toast = useToast()
const { token } = useAuth()
const { chapterId, reloadCohorts } = useAdminScope()
const STATUS: [string, string][] = [['applications_open', 'Waiting list open'], ['running', 'Running'], ['completed', 'Finished']]

const rows = ref<any[]>([]); const status = ref('idle'); const error = ref(''); const busy = ref('')
async function load() {
  if (!chapterId.value) { rows.value = []; status.value = 'ready'; return }
  if (status.value !== 'ready') status.value = 'loading'
  try { rows.value = (await api('cohorts', { query: { chapterId: chapterId.value } })).data ?? []; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch(chapterId, () => { status.value = 'idle'; load() }, { immediate: true })

// The API answers 409 with counts when a delete needs confirming, so read the error body here.
async function post(body: any): Promise<{ ok: boolean; data: any; message?: string }> {
  try { return { ok: true, data: await $fetch('/api/v1/cohorts', { method: 'POST', body, headers: token.value ? { Authorization: `Bearer ${token.value}` } : {} }) } }
  catch (e: any) { return { ok: false, data: e?.data ?? {}, message: e?.data?.error || e.message } }
}

async function act(c: any, body: any, done: string) {
  busy.value = c.id
  try { const r: any = await api('cohorts', { method: 'POST', body: { cohortId: c.id, ...body } }); toast(r?.message || done); await load() }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}

async function remove(c: any) {
  busy.value = c.id
  try {
    let r = await post({ action: 'delete-cohort', cohortId: c.id })
    if (!r.ok && r.data?.needsConfirm) {
      const n = r.data.counts || {}
      const bits = [n.members && `${n.members} member${n.members === 1 ? '' : 's'} (they go back to Community)`, n.applications && `${n.applications} application${n.applications === 1 ? '' : 's'}`, n.weeks && `${n.weeks} week${n.weeks === 1 ? '' : 's'}`, n.sessions && `${n.sessions} session${n.sessions === 1 ? '' : 's'}`].filter(Boolean).join(', ')
      if (!confirm(`Delete "${c.name}"?\n\nThis permanently removes it with: ${bits}.\nThis cannot be undone.`)) return
      r = await post({ action: 'delete-cohort', cohortId: c.id, force: true })
    }
    if (!r.ok) { toast(r.message || 'Could not delete this cohort.'); return }
    toast(`${c.name} was deleted`); await load(); reloadCohorts()
  } finally { busy.value = '' }
}

// New cohort
const adding = ref(false); const saving = ref(false)
const form = reactive({ name: '', startsOn: '', capacity: '' })
async function create() {
  if (!form.name.trim()) return toast('Give the cohort a name.')
  saving.value = true
  try {
    await api('cohorts', { method: 'POST', body: { chapterId: chapterId.value, name: form.name.trim(), capacity: form.capacity ? parseInt(form.capacity, 10) : null, startsOn: form.startsOn || null } })
    toast('Cohort created'); Object.assign(form, { name: '', startsOn: '', capacity: '' }); adding.value = false; await load(); reloadCohorts()
  } catch (e: any) { toast(e.message) } finally { saving.value = false }
}

// Cohort email list: people who sign up with one of these emails join the cohort automatically.
const rosterCohort = ref(''); const roster = ref<any[]>([]); const rosterErr = ref(''); const emails = ref(''); const adding2 = ref(false)
watch(rows, list => { if (!list.some(c => c.id === rosterCohort.value)) rosterCohort.value = list[0]?.id ?? '' })
async function loadRoster() {
  roster.value = []; rosterErr.value = ''
  if (!rosterCohort.value) return
  try { roster.value = (await api('roster', { query: { cohortId: rosterCohort.value } })).data ?? [] } catch (e: any) { rosterErr.value = e.message }
}
watch(rosterCohort, loadRoster)
const joined = computed(() => roster.value.filter(r => r.claimed_at).length)
async function addEmails() {
  if (!emails.value.trim()) return toast('Paste at least one email.')
  adding2.value = true
  try {
    const r = (await api('roster', { method: 'POST', body: { action: 'add', cohortId: rosterCohort.value, emails: emails.value.trim() } })).data ?? {}
    const parts = [`${r.added ?? 0} added`]
    if (r.admittedNow) parts.push(`${r.admittedNow} moved in now`)
    if (r.waiting) parts.push(`${r.waiting} will join when they sign up`)
    if (r.alreadyListed) parts.push(`${r.alreadyListed} already listed`)
    if (r.invalid?.length) parts.push(`not valid: ${r.invalid.join(', ')}`)
    if (r.skipped?.length) parts.push(`not changed: ${r.skipped.map((x: any) => `${x.email} (${x.reason})`).join(', ')}`)
    toast(parts.join('. ') + '.'); emails.value = ''; await loadRoster()
  } catch (e: any) { toast(e.message) } finally { adding2.value = false }
}
async function removeEmail(r: any) {
  if (!confirm(`Take ${r.email} off the list?`)) return
  try { await api('roster', { method: 'POST', body: { action: 'remove', id: r.id } }); roster.value = roster.value.filter(x => x.id !== r.id) } catch (e: any) { toast(e.message) }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Cohorts" lede="Create and manage the cohorts in a chapter, and the email list that lets people join one." />
    <AdminScope :cohort="false"><button class="btn btn-sm btn-ink" :disabled="!chapterId" @click="adding = true">Add a cohort</button></AdminScope>

    <HubState skeleton="list" :status="status" :error="error" :rows="3" :empty="!rows.length" empty-text="No cohorts in this chapter yet." @retry="load">
      <AdminTable :rows="rows" :columns="[{ key: 'name', label: 'Cohort' }, { key: 'status', label: 'Status' }, { key: 'starts_on', label: 'Starts' }, { key: 'capacity', label: 'Capacity' }, { key: 'actions', label: '' }]">
        <template #cell-name="{ row }">{{ row.name }} <span v-if="row.kind === 'club_track'" class="chip ml-1">Club track</span></template>
        <template #cell-status="{ row }">
          <span v-if="row.kind === 'club_track'" class="text-ink/55">Always open</span>
          <select v-else class="field py-1.5" :value="row.status" :disabled="busy === row.id" :aria-label="`Status of ${row.name}`" @change="act(row, { action: 'set-status', status: ($event.target as HTMLSelectElement).value }, 'Status saved')">
            <option v-for="[v, l] in STATUS" :key="v" :value="v">{{ l }}</option>
            <option v-if="!STATUS.some(s => s[0] === row.status)" :value="row.status">{{ row.status }}</option>
          </select>
        </template>
        <template #cell-starts_on="{ row }">
          <span v-if="row.kind === 'club_track'">—</span>
          <input v-else type="date" class="field py-1.5" :value="row.starts_on ? String(row.starts_on).slice(0, 10) : ''" :disabled="busy === row.id" :aria-label="`Start date of ${row.name}`"
            @change="act(row, { action: 'set-start', startsOn: ($event.target as HTMLInputElement).value || null }, 'Start date saved')">
        </template>
        <template #cell-actions="{ row }">
          <div v-if="row.kind !== 'club_track'" class="flex flex-wrap justify-end gap-2">
            <button class="btn btn-sm btn-line" :disabled="busy === row.id" @click="act(row, { action: 'clone-curriculum' }, 'Curriculum cloned')">Clone 12-week curriculum</button>
            <button class="btn btn-sm btn-line text-coral" :disabled="busy === row.id" @click="remove(row)">Delete</button>
          </div>
        </template>
      </AdminTable>

      <section class="card mt-6 p-5">
        <h2 class="text-lg font-semibold">Cohort email list</h2>
        <p class="mb-4 text-sm text-ink/55">Anyone who signs up with one of these emails joins the cohort automatically. Anyone already on the Hub is moved in straight away. Spaces, commas and new lines all work.</p>
        <label class="fld mb-3 max-w-xs">Cohort<select v-model="rosterCohort"><option v-if="!rows.length" value="">No cohorts yet</option><option v-for="c in rows" :key="c.id" :value="c.id">{{ c.name }}{{ c.kind === 'club_track' ? ' (Club)' : '' }}</option></select></label>
        <label class="fld mb-3">Emails<textarea v-model="emails" rows="4" placeholder="ada@example.com, tolu@example.com" /></label>
        <button class="btn btn-sm btn-ink" :disabled="adding2 || !rosterCohort" @click="addEmails">Add to this cohort</button>
        <p v-if="rosterErr" class="mt-4 text-sm text-coral">{{ rosterErr }}</p>
        <template v-else-if="rosterCohort">
          <p class="mb-2 mt-5 text-sm text-ink/55">{{ roster.length }} on the list · {{ joined }} joined · {{ roster.length - joined }} waiting to sign up</p>
          <AdminTable :rows="roster" :search="r => r.email" empty="No emails yet." :columns="[{ key: 'email', label: 'Email' }, { key: 'state', label: 'Status' }, { key: 'x', label: '' }]">
            <template #cell-state="{ row }">{{ row.claimed_at ? `Joined${row.first_name ? `: ${fullName(row)}` : ''}` : 'Waiting to sign up' }}</template>
            <template #cell-x="{ row }"><button v-if="!row.claimed_at" class="btn btn-sm btn-line" @click="removeEmail(row)">Remove</button></template>
          </AdminTable>
        </template>
      </section>
    </HubState>

    <HubModal v-model="adding" title="Add a cohort">
      <form class="grid gap-3" @submit.prevent="create">
        <label class="fld">Cohort name<input v-model="form.name" placeholder="e.g. Cohort 1" required></label>
        <label class="fld">Start date (optional)<input v-model="form.startsOn" type="date"></label>
        <label class="fld">Capacity (optional)<input v-model="form.capacity" type="number" min="1"></label>
        <button class="btn btn-ink" :disabled="saving">Create cohort</button>
      </form>
    </HubModal>
  </div>
</template>
