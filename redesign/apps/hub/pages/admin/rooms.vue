<script setup lang="ts">
// Admin: community chat rooms for a chapter or the whole network. Create rooms, archive or restore them.
const toast = useToast()
const { chapterId, isSuper } = useAdminScope()
const rows = ref<any[]>([]); const status = ref('idle'); const error = ref(''); const busy = ref('')
const open = ref(false); const form = reactive({ name: '', description: '', scope: 'chapter' })

async function load() {
  if (!chapterId.value) { rows.value = []; status.value = 'ready'; return }
  status.value = 'loading'
  try { rows.value = (await api('forum', { query: { admin: 1, chapterId: chapterId.value } })).data ?? []; status.value = 'ready'; error.value = '' }
  catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch(chapterId, load, { immediate: true })
const canManage = (r: any) => !!r.chapter_id || isSuper.value

async function setArchived(r: any, archived: boolean) {
  if (archived && !confirm(`Archive #${r.name}? Members will no longer see it. Messages are kept.`)) return
  busy.value = r.id
  try {
    await api('forum', { method: 'POST', body: { action: 'set-archived', roomId: r.id, archived } })
    toast(archived ? `#${r.name} archived` : `#${r.name} restored`); r.archived = archived
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
async function create() {
  if (!form.name.trim()) return toast('Give the room a name.')
  busy.value = 'new'
  try {
    await api('forum', { method: 'POST', body: { action: 'create-room', chapterId: form.scope === 'network' ? null : chapterId.value, name: form.name, description: form.description } })
    toast('Room created. Members will see it straight away.')
    Object.assign(form, { name: '', description: '', scope: 'chapter' }); open.value = false; load()
  } catch (e: any) { toast(e.message) } finally { busy.value = '' }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Community rooms" lede="Open rooms where members chat. Archiving hides a room from members but keeps its messages. Reported messages show up in Reports." />
    <AdminScope :cohort="false"><button class="btn btn-sm btn-ink" :disabled="!chapterId" @click="open = true">Add a room</button></AdminScope>
    <HubState skeleton="list" :status="status" :error="error" :rows="4" :empty="!chapterId" empty-text="Pick a chapter above first." @retry="load">
      <AdminTable :rows="rows" :search="(r: any) => `${r.name} ${r.description ?? ''}`" empty="No rooms yet."
        :columns="[{ key: 'name', label: 'Room' }, { key: 'scope', label: 'Open to' }, { key: 'message_count', label: 'Messages' }, { key: 'status', label: 'Status' }, { key: 'act', label: '', class: 'text-right' }]">
        <template #cell-name="{ row }"><p class="font-medium">#{{ row.name }}</p><p v-if="row.description" class="text-xs text-ink/55">{{ row.description }}</p></template>
        <template #cell-scope="{ row }">{{ row.chapter_id ? 'This chapter' : 'Everyone' }}</template>
        <template #cell-status="{ row }"><span class="chip" :class="{ 'chip-on': !row.archived }">{{ row.archived ? 'Archived' : 'Live' }}</span></template>
        <template #cell-act="{ row }">
          <button v-if="canManage(row)" class="btn btn-sm btn-line" :disabled="busy === row.id" @click="setArchived(row, !row.archived)">{{ row.archived ? 'Restore' : 'Archive' }}</button>
        </template>
      </AdminTable>
    </HubState>

    <HubModal v-model="open" title="Add a room">
      <form class="grid gap-3" @submit.prevent="create">
        <label class="fld">Room name<input v-model="form.name" class="field" maxlength="60" required placeholder="e.g. Fintech builders"></label>
        <label class="fld">Short description (optional)<input v-model="form.description" class="field" maxlength="200"></label>
        <label class="fld">Open to<select v-model="form.scope"><option value="chapter">This chapter only</option><option value="network" :disabled="!isSuper">Everyone (all chapters)</option></select></label>
        <button class="btn btn-ink" :disabled="busy === 'new'">Create room</button>
      </form>
    </HubModal>
  </div>
</template>
