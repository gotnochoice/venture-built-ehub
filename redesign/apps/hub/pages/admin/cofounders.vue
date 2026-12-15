<script setup lang="ts">
// Admin: co-founders members invited to their project. Who was invited, who joined, and who finished the short set-up.
const toast = useToast()
const { chapterId } = useAdminScope()
const rows = ref<any[]>([]); const status = ref('idle'); const error = ref(''); const off = ref(false)
async function load() {
  if (!chapterId.value) { rows.value = []; status.value = 'ready'; return }
  status.value = 'loading'
  try {
    const r = await api('cofounder-team', { query: { all: 1, chapterId: chapterId.value } })
    off.value = r.setup === false; rows.value = r.data ?? []; status.value = 'ready'; error.value = ''
  } catch (e: any) { error.value = e.message; status.value = 'error' }
}
watch(chapterId, load, { immediate: true })

const stateOf = (x: any) => x.status === 'accepted' ? (x.onboarded_at ? 'Joined, set up' : 'Joined, not set up yet') : x.status === 'pending' ? 'Invited, not joined' : 'Cancelled'
const whoOf = (x: any) => x.status === 'accepted' && x.joined_first ? `${x.joined_first} ${x.joined_last || ''}`.trim() : (x.first_name || '')
const tiles = computed(() => {
  const joined = rows.value.filter(x => x.status === 'accepted')
  return [[rows.value.length, 'Invited'], [joined.length, 'Joined'], [joined.filter(x => x.onboarded_at).length, 'Set up'], [rows.value.filter(x => x.status === 'pending').length, 'Waiting']] as [number, string][]
})
async function copyEmails(list: any[]) {
  const emails = [...new Set(list.map(x => x.email).filter(Boolean))]
  if (!emails.length) return toast('No emails to copy.')
  try { await navigator.clipboard.writeText(emails.join(', ')); toast(`Copied ${emails.length} email${emails.length === 1 ? '' : 's'}`) } catch { toast('Could not copy. Your browser blocked it.') }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Co-founders" lede="Cohort and Club members can invite their co-founder from their project. Here is who was invited, who joined, and who finished the set-up." />
    <AdminScope :cohort="false" />

    <HubState skeleton="list" :status="status" :error="error" :rows="4" :empty="off || !rows.length"
      :empty-text="off ? 'Not switched on yet. Go to Admin home, run the setup check, then click Fix it for me.' : 'No one has been invited yet.'" @retry="load">
      <div class="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div v-for="[n, l] in tiles" :key="l" class="card p-4 text-center"><p class="text-2xl font-bold">{{ n }}</p><p class="text-xs text-ink/55">{{ l }}</p></div>
      </div>
      <AdminTable :rows="rows" :search="x => `${x.project} ${x.email} ${whoOf(x)} ${x.inviter_first} ${x.inviter_last}`"
        :columns="[{ key: 'project', label: 'Project' }, { key: 'by', label: 'Invited by' }, { key: 'who', label: 'Co-founder' }, { key: 'state', label: 'Status' }, { key: 'created_at', label: 'Invited' }]">
        <template #tools="{ shown }"><button class="btn btn-sm btn-line" @click="copyEmails(shown)">Copy emails</button></template>
        <template #cell-by="{ row }">{{ `${row.inviter_first || ''} ${row.inviter_last || ''}`.trim() || '—' }}</template>
        <template #cell-who="{ row }">{{ whoOf(row) }}<span class="block text-xs text-ink/55">{{ row.email }}</span></template>
        <template #cell-state="{ row }"><span class="chip" :class="{ 'chip-on': row.status === 'accepted' && row.onboarded_at }">{{ stateOf(row) }}</span></template>
        <template #cell-created_at="{ row }">{{ fmtDate(row.created_at) }}</template>
      </AdminTable>
    </HubState>
  </div>
</template>
