<script setup lang="ts">
// Admin: chapters and the campus each belongs to. Super admins create them, and delete one by moving its contents to another.
const toast = useToast()
const { token } = useAuth()
const { isSuper, chapters } = useAdminScope()
const rows = computed<any[]>(() => chapters.data.value ?? [])

// The API answers 409 with counts when a chapter is not empty, so read the error body here.
async function post(body: any): Promise<{ ok: boolean; data: any; message?: string }> {
  try { return { ok: true, data: await $fetch('/api/v1/chapters', { method: 'POST', body, headers: token.value ? { Authorization: `Bearer ${token.value}` } : {} }) } }
  catch (e: any) { return { ok: false, data: e?.data ?? {}, message: e?.data?.error || e.message } }
}

// New chapter
const adding = ref(false); const saving = ref(false)
const form = reactive({ universityName: '', name: '', slug: '' })
async function create() {
  saving.value = true
  try {
    await api('chapters', { method: 'POST', body: { ...form } })
    toast('Chapter created'); Object.assign(form, { universityName: '', name: '', slug: '' }); adding.value = false; await chapters.refresh()
  } catch (e: any) { toast(e.message) } finally { saving.value = false }
}

// Delete: an empty chapter goes straight away; otherwise pick where its members and content move to.
const busy = ref(''); const del = ref<any>(null); const moveTo = ref(''); const delOpen = ref(false)
const COUNT_NAMES: [string, string, string?][] = [['members', 'member'], ['cohorts', 'cohort'], ['sessions', 'session'], ['announcements', 'announcement'], ['resources', 'resource'], ['opportunities', 'opportunity', 'opportunities'], ['rooms', 'room'], ['pods', 'pod'], ['problems', 'problem'], ['reports', 'report']]
const delBits = computed(() => {
  const c = del.value?.counts ?? {}
  return COUNT_NAMES.filter(([k]) => c[k] > 0).map(([k, one, many]) => `${c[k]} ${c[k] === 1 ? one : (many ?? one + 's')}`).join(', ')
})
async function startDelete(ch: any) {
  if (!confirm(`Delete "${ch.name}"? If it is empty it goes straight away.`)) return
  busy.value = ch.id
  try {
    const r = await post({ action: 'delete-chapter', chapterId: ch.id })
    if (r.ok) { toast(`${ch.name} was deleted`); await chapters.refresh(); return }
    if (!r.data?.needsTarget) { toast(r.message || 'Could not delete this chapter.'); return }
    del.value = { ...ch, counts: r.data.counts }; moveTo.value = rows.value.find(x => x.id !== ch.id)?.id ?? ''; delOpen.value = true
  } finally { busy.value = '' }
}
async function confirmDelete() {
  const ch = del.value; const target = rows.value.find(x => x.id === moveTo.value)
  if (!ch || !target) return
  if (!confirm(`Move everything from "${ch.name}" to "${target.name}" and delete "${ch.name}"? This cannot be undone.`)) return
  busy.value = ch.id
  try {
    const r = await post({ action: 'delete-chapter', chapterId: ch.id, moveTo: moveTo.value, force: true })
    if (!r.ok) { toast(r.message || 'Could not delete this chapter.'); return }
    toast(`${ch.name} was deleted and its contents moved to ${target.name}`); delOpen.value = false; del.value = null; await chapters.refresh()
  } finally { busy.value = '' }
}
</script>

<template>
  <div>
    <HubHead eyebrow="Admin" title="Chapters" lede="Each chapter and the campus it belongs to. Only super admins can add or delete one." />
    <div v-if="isSuper" class="mb-4 flex justify-end"><button class="btn btn-sm btn-ink" @click="adding = true">Add a chapter</button></div>

    <HubState skeleton="list" :status="chapters.status.value" :error="chapters.error.value" :rows="3" :empty="!rows.length" empty-text="No chapters yet." @retry="chapters.refresh()">
      <AdminTable :rows="rows" :search="r => `${r.name} ${r.university_name}`" :columns="[{ key: 'name', label: 'Chapter' }, { key: 'university_name', label: 'University' }, { key: 'slug', label: 'Slug' }, { key: 'x', label: '' }]">
        <template #cell-x="{ row }">
          <button v-if="isSuper && rows.length > 1" class="btn btn-sm btn-line text-coral" :disabled="busy === row.id" @click="startDelete(row)">Delete</button>
        </template>
      </AdminTable>
    </HubState>

    <HubModal v-model="adding" title="Add a chapter">
      <form class="grid gap-3" @submit.prevent="create">
        <label class="fld">University<input v-model="form.universityName" placeholder="e.g. Obafemi Awolowo University" required></label>
        <label class="fld">Chapter name<input v-model="form.name" placeholder="e.g. OAU Chapter" required></label>
        <label class="fld">Slug<input v-model="form.slug" placeholder="e.g. oau" required></label>
        <button class="btn btn-ink" :disabled="saving">Create chapter</button>
      </form>
    </HubModal>

    <HubModal v-model="delOpen" :title="`Delete ${del?.name ?? 'chapter'}`">
      <p class="mb-4 text-sm text-ink/70">It has {{ delBits }}. They will all move to the chapter you pick, then "{{ del?.name }}" is deleted. Its Club track is merged into the other chapter's Club track (its curriculum is not kept). This cannot be undone.</p>
      <label class="fld mb-4">Move everything to<select v-model="moveTo"><option v-for="o in rows.filter(x => x.id !== del?.id)" :key="o.id" :value="o.id">{{ o.name }}</option></select></label>
      <div class="flex gap-2">
        <button class="btn btn-sm btn-ink" :disabled="!!busy || !moveTo" @click="confirmDelete">Move everything and delete</button>
        <button class="btn btn-sm btn-line" @click="delOpen = false">Cancel</button>
      </div>
    </HubModal>
  </div>
</template>
