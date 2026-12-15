<script setup lang="ts">
// Admin: pick members to feature on the website or social media, and track the outreach (picked, contacted, published).
const toast = useToast()
const { chapterId } = useAdminScope()
const STATUSES = [['picked', 'Picked'], ['contacted', 'Contacted'], ['published', 'Published']] as const
const rows = ref<any[]>([]); const status = ref('idle'); const error = ref(''); const busy = ref('')
const filter = ref('')

async function load() {
  if (!chapterId.value) { rows.value = []; status.value = 'ready'; return }
  status.value = 'loading'
  try { rows.value = (await api('spotlights', { query: { chapterId: chapterId.value } })).data ?? []; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch(chapterId, load, { immediate: true })
const shown = computed(() => filter.value ? rows.value.filter(r => r.status === filter.value) : rows.value)

// Pick a member: look them up by email, then add with an optional note.
const email = ref(''); const found = ref<any>(null); const note = ref('')
async function find() {
  const em = email.value.trim(); if (!em) return
  busy.value = 'find'; found.value = null
  try { found.value = (await api('users', { query: { email: em } })).data; if (!found.value) toast('No registered user with that email yet.') }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
async function create() {
  if (!found.value) return
  busy.value = 'create'
  try {
    await api('spotlights', { method: 'POST', body: { userId: found.value.id, note: note.value.trim() || null } })
    toast(`${found.value.first_name} added to Spotlights`)
    found.value = null; email.value = ''; note.value = ''; await load()
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}

async function setStatus(s: any, to: string) {
  const was = s.status; s.status = to; busy.value = s.id
  try { await api('spotlights', { method: 'POST', body: { action: 'update-status', id: s.id, status: to } }); toast(`${fullName(s)}: ${to}`) }
  catch (e: any) { s.status = was; toast(e.message) } finally { busy.value = '' }
}

// Edit the note: update-status also takes `note` (sent with the current status). An empty note clears it.
const editId = ref(''); const draft = ref('')
function startNote(s: any) { editId.value = s.id; draft.value = s.note ?? '' }
async function saveNote(s: any) {
  const text = draft.value.trim(); busy.value = s.id
  try { await api('spotlights', { method: 'POST', body: { action: 'update-status', id: s.id, status: s.status, note: text } }); s.note = text || null; editId.value = ''; toast('Note saved') }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Spotlights" lede="Pick a member to feature on the website or social media, and track the outreach." />
    <AdminScope :cohort="false">
      <div class="tabs" role="tablist">
        <button role="tab" class="tab" :aria-selected="!filter" @click="filter = ''">All</button>
        <button v-for="[k, l] in STATUSES" :key="k" role="tab" class="tab" :aria-selected="filter === k" @click="filter = k">{{ l }}</button>
      </div>
    </AdminScope>

    <section class="card mb-4 p-5">
      <h2 class="font-semibold">Pick a member</h2>
      <form class="mt-3 flex flex-wrap gap-2" @submit.prevent="find">
        <input v-model="email" type="email" class="field max-w-sm flex-1 py-2" placeholder="student@example.com" aria-label="Member email">
        <button class="btn btn-sm btn-line" :disabled="busy === 'find' || !email.trim()">Find</button>
      </form>
      <div v-if="found" class="mt-4 flex flex-wrap items-end gap-3 rounded-2xl bg-paper/70 p-4">
        <HubAvatar :initials="initialsOf(fullName(found))" :hue="hueOf(found.id)" />
        <div class="min-w-40"><p class="font-semibold">{{ fullName(found) }}</p><p class="text-xs text-ink/55">{{ found.email }}</p></div>
        <label class="fld min-w-56 flex-1">Note (optional)<input v-model="note" class="field py-2" placeholder="Why this person"></label>
        <button class="btn btn-sm btn-ink" :disabled="busy === 'create'" @click="create">Add to Spotlights</button>
      </div>
    </section>

    <HubState skeleton="list" :status="status" :error="error" :rows="3" :empty="!rows.length" empty-text="No spotlights yet. Pick a member above." @retry="load">
      <AdminTable :rows="shown" :search="r => `${fullName(r)} ${r.email} ${r.note ?? ''}`" empty="No spotlights with this status."
        :columns="[{ key: 'name', label: 'Member' }, { key: 'note', label: 'Note' }, { key: 'created_at', label: 'Picked' }, { key: 'status', label: 'Status' }]">
        <template #cell-name="{ row }"><NuxtLink :to="`/members/${row.user_id}`" class="font-medium hover:underline">{{ fullName(row) }}</NuxtLink><p class="text-xs text-ink/55">{{ row.email }}</p></template>
        <template #cell-note="{ row }">
          <form v-if="editId === row.id" class="flex flex-wrap gap-2" @submit.prevent="saveNote(row)">
            <input v-model="draft" class="field min-w-48 flex-1 py-1.5" maxlength="500" placeholder="Why this person" aria-label="Note">
            <button class="btn btn-sm btn-ink" :disabled="busy === row.id">Save</button><button type="button" class="btn btn-sm btn-line" @click="editId = ''">Cancel</button>
          </form>
          <span v-else class="text-ink/70">{{ row.note || '—' }} <button class="ml-1 text-xs font-semibold text-deep underline" @click="startNote(row)">Edit</button></span>
        </template>
        <template #cell-created_at="{ row }"><span class="whitespace-nowrap">{{ fmtDate(row.created_at) }}</span></template>
        <template #cell-status="{ row }">
          <select class="field py-1.5" :value="row.status" :disabled="busy === row.id" aria-label="Status" @change="setStatus(row, ($event.target as HTMLSelectElement).value)">
            <option v-for="[k, l] in STATUSES" :key="k" :value="k">{{ l }}</option>
          </select>
        </template>
      </AdminTable>
    </HubState>
  </div>
</template>
