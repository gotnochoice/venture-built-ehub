<script setup lang="ts">
// Admin: internships, competitions, perks and other opportunities for a chapter. Post, archive, restore or delete.
const toast = useToast()
const { chapterId } = useAdminScope()
const KINDS: Record<string, string> = { internship: 'Internship', fellowship: 'Fellowship', competition: 'Competition', hackathon: 'Hackathon', grant: 'Grant or programme', event: 'Event', workshop: 'Workshop', mentorship: 'Mentorship', collaboration: 'Looking for collaborators', credits: 'Cloud & hosting credits', perk: 'AI & software perks', other: 'Other' }
const rows = ref<any[]>([]); const status = ref('idle'); const error = ref(''); const busy = ref('')
const open = ref(false)
const blank = () => ({ title: '', kind: 'internship', organisation: '', location: '', description: '', link: '', deadline: '' })
const form = reactive(blank())

async function load() {
  if (!chapterId.value) { rows.value = []; status.value = 'ready'; return }
  status.value = 'loading'
  try { rows.value = (await api('opportunities', { query: { all: 1, chapterId: chapterId.value } })).data ?? []; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch(chapterId, load, { immediate: true })

const today = new Date().toISOString().slice(0, 10)
const day = (o: any) => o.deadline ? String(o.deadline).slice(0, 10) : ''
const state = (o: any) => o.status === 'archived' ? 'Archived' : day(o) && day(o) < today ? 'Expired' : 'Live'

async function create() {
  busy.value = 'form'
  try {
    await api('opportunities', { method: 'POST', body: { chapterId: chapterId.value, ...form } })
    toast('Opportunity posted.'); Object.assign(form, blank()); open.value = false; load()
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
async function setStatus(o: any, to: 'archived' | 'published') {
  busy.value = o.id
  try { await api(`opportunities/${o.id}`, { method: 'PATCH', body: { status: to } }); o.status = to; toast(to === 'archived' ? 'Archived' : 'Restored') }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
async function remove(o: any) {
  if (!confirm(`Delete "${o.title}" for good? Archive it instead if you may want it back.`)) return
  busy.value = o.id
  try { await api(`opportunities/${o.id}`, { method: 'DELETE' }); rows.value = rows.value.filter(x => x.id !== o.id); toast('Deleted') }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
// TODO: edit an existing opportunity (PATCH supports it; the old admin had no edit form either)
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Opportunities" lede="Internships, competitions, hackathons, fellowships and calls for collaborators. Members see them until the deadline passes or you archive them." />
    <AdminScope :cohort="false"><button class="btn btn-sm btn-ink" :disabled="!chapterId" @click="open = true">Add an opportunity</button></AdminScope>
    <HubState skeleton="list" :status="status" :error="error" :rows="4" :empty="!chapterId" empty-text="Pick a chapter above first." @retry="load">
      <AdminTable :rows="rows" :search="(o: any) => `${o.title} ${o.organisation ?? ''} ${KINDS[o.kind] ?? o.kind}`" empty="No opportunities yet."
        :columns="[{ key: 'title', label: 'Title' }, { key: 'kind', label: 'Type' }, { key: 'deadline', label: 'Deadline' }, { key: 'status', label: 'Status' }, { key: 'act', label: '', class: 'text-right whitespace-nowrap' }]">
        <template #cell-title="{ row }"><p class="font-medium">{{ row.title }}</p><p v-if="row.organisation" class="text-xs text-ink/55">{{ row.organisation }}</p></template>
        <template #cell-kind="{ row }">{{ KINDS[row.kind] ?? row.kind }}</template>
        <template #cell-deadline="{ row }">{{ day(row) ? fmtDate(day(row) + 'T12:00:00') : 'None' }}</template>
        <template #cell-status="{ row }"><span class="chip" :class="{ 'chip-on': state(row) === 'Live' }">{{ state(row) }}</span></template>
        <template #cell-act="{ row }">
          <div class="flex justify-end gap-2">
            <button class="btn btn-sm btn-line" :disabled="busy === row.id" @click="setStatus(row, row.status === 'archived' ? 'published' : 'archived')">{{ row.status === 'archived' ? 'Restore' : 'Archive' }}</button>
            <button class="btn btn-sm btn-line" :disabled="busy === row.id" @click="remove(row)">Delete</button>
          </div>
        </template>
      </AdminTable>
    </HubState>

    <HubModal v-model="open" title="Add an opportunity" wide>
      <form class="grid gap-3" @submit.prevent="create">
        <label class="fld">Title<input v-model="form.title" class="field" maxlength="200" required></label>
        <div class="grid gap-3 md:grid-cols-3">
          <label class="fld">Type<select v-model="form.kind"><option v-for="(l, k) in KINDS" :key="k" :value="k">{{ l }}</option></select></label>
          <label class="fld">Organisation (optional)<input v-model="form.organisation" class="field" maxlength="200"></label>
          <label class="fld">Location (optional)<input v-model="form.location" class="field" maxlength="200" placeholder="Remote, Lagos, OAU campus..."></label>
        </div>
        <label class="fld">Description<textarea v-model="form.description" class="field" rows="4" maxlength="4000" /></label>
        <div class="grid gap-3 md:grid-cols-2">
          <label class="fld">Link to apply or read more (optional)<input v-model="form.link" type="url" class="field" placeholder="https://"></label>
          <label class="fld">Deadline (optional)<input v-model="form.deadline" type="date" class="field"></label>
        </div>
        <button class="btn btn-ink" :disabled="busy === 'form'">Post opportunity</button>
      </form>
    </HubModal>
  </div>
</template>
