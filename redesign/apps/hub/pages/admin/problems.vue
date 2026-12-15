<script setup lang="ts">
// Admin: real problems members can choose to work on. Post, edit, archive or restore them.
const toast = useToast()
const { chapterId, isSuper } = useAdminScope()
const SECTORS: Record<string, string> = { fintech: 'Fintech', agriculture: 'Agriculture', healthcare: 'Healthcare', education: 'Education', logistics: 'Logistics', energy: 'Energy', climate: 'Climate', ecommerce: 'E-commerce', other: 'Other' }
const rows = ref<any[]>([]); const status = ref('idle'); const error = ref(''); const busy = ref('')
const open = ref(false); const editing = ref<string | null>(null)
const blank = () => ({ title: '', sector: 'fintech', organisation: '', description: '', affected: '', scope: 'chapter' })
const form = reactive(blank())

async function load() {
  if (!chapterId.value) { rows.value = []; status.value = 'ready'; return }
  status.value = 'loading'
  try { rows.value = (await api('problems', { query: { admin: 1, chapterId: chapterId.value } })).data ?? []; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch(chapterId, load, { immediate: true })
const canManage = (p: any) => !!p.chapter_id || isSuper.value

function startNew() { Object.assign(form, blank()); editing.value = null; open.value = true }
function startEdit(p: any) {
  Object.assign(form, { title: p.title, sector: p.sector, organisation: p.organisation || '', description: p.description || '', affected: p.affected || '', scope: p.chapter_id ? 'chapter' : 'network' })
  editing.value = p.id; open.value = true
}
async function save() {
  busy.value = 'form'
  const { scope, ...fields } = form
  try {
    await api('problems', { method: 'POST', body: editing.value ? { action: 'update', id: editing.value, ...fields } : { action: 'create', chapterId: scope === 'network' ? null : chapterId.value, ...fields } })
    toast(editing.value ? 'Problem updated.' : 'Problem posted. Members can see it straight away.')
    open.value = false; load()
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
async function setArchived(p: any, archived: boolean) {
  if (archived && !confirm('Archive this problem? Members will no longer see it, but who was interested is kept.')) return
  busy.value = p.id
  try { await api('problems', { method: 'POST', body: { action: 'set-archived', id: p.id, archived } }); p.archived = archived; toast(archived ? 'Problem archived' : 'Problem restored') }
  catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Problems to solve" lede="Post real problems, including ones raised by businesses. Members say which they want to work on. Archive a problem to hide it without losing who was interested." />
    <AdminScope :cohort="false"><button class="btn btn-sm btn-ink" :disabled="!chapterId" @click="startNew">Add a problem</button></AdminScope>
    <HubState skeleton="list" :status="status" :error="error" :rows="4" :empty="!chapterId" empty-text="Pick a chapter above first." @retry="load">
      <AdminTable :rows="rows" :search="(p: any) => `${p.title} ${p.organisation ?? ''} ${p.sector}`" empty="No problems yet."
        :columns="[{ key: 'title', label: 'Problem' }, { key: 'scope', label: 'Open to' }, { key: 'interest_count', label: 'Interested' }, { key: 'status', label: 'Status' }, { key: 'act', label: '', class: 'text-right whitespace-nowrap' }]">
        <template #cell-title="{ row }"><p class="font-medium">{{ row.title }}</p><p class="text-xs text-ink/55">{{ SECTORS[row.sector] ?? row.sector }}<template v-if="row.organisation"> · {{ row.organisation }}</template></p></template>
        <template #cell-scope="{ row }">{{ row.chapter_id ? 'This chapter' : 'Everyone' }}</template>
        <template #cell-status="{ row }"><span class="chip" :class="{ 'chip-on': !row.archived }">{{ row.archived ? 'Archived' : 'Live' }}</span></template>
        <template #cell-act="{ row }">
          <div v-if="canManage(row)" class="flex justify-end gap-2">
            <button class="btn btn-sm btn-line" @click="startEdit(row)">Edit</button>
            <button class="btn btn-sm btn-line" :disabled="busy === row.id" @click="setArchived(row, !row.archived)">{{ row.archived ? 'Restore' : 'Archive' }}</button>
          </div>
        </template>
      </AdminTable>
    </HubState>

    <HubModal v-model="open" :title="editing ? 'Edit problem' : 'Add a problem'" wide>
      <form class="grid gap-3" @submit.prevent="save">
        <label class="fld">The problem in one line<input v-model="form.title" class="field" maxlength="200" required placeholder="e.g. Students can't find safe, affordable housing near campus"></label>
        <div class="grid gap-3 md:grid-cols-3">
          <label class="fld">Sector<select v-model="form.sector"><option v-for="(l, k) in SECTORS" :key="k" :value="k">{{ l }}</option></select></label>
          <label class="fld">Raised by (optional)<input v-model="form.organisation" class="field" maxlength="120" placeholder="A business, NGO or organisation"></label>
          <label v-if="!editing" class="fld">Open to<select v-model="form.scope"><option value="chapter">This chapter only</option><option value="network" :disabled="!isSuper">Everyone (all chapters)</option></select></label>
        </div>
        <label class="fld">The problem<textarea v-model="form.description" class="field" rows="4" maxlength="2000" placeholder="What is going wrong, and what evidence is there? Link a source if you can." /></label>
        <label class="fld">Who's affected (optional)<input v-model="form.affected" class="field" maxlength="300"></label>
        <button class="btn btn-ink" :disabled="busy === 'form'">{{ editing ? 'Save changes' : 'Post problem' }}</button>
      </form>
    </HubModal>
  </div>
</template>
